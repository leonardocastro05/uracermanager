/**
 * Local-only load test for 3 simultaneous online races and 20 real WebSocket clients at 2 Hz.
 * Usage: npx tsx scripts/loadTestOnlineRaces.ts
 * Never imported or executed by the production server.
 */
import { performance } from 'node:perf_hooks';
import { WebSocket, WebSocketServer } from 'ws';
import type { LeagueRaceCarSnapshot, LeagueRaceEntrantSnapshot } from '../src/types';
import { OnlineRaceSnapshotBuffer, shortestWrapDelta } from '../src/utils/raceSnapshotBuffer';
import type { LeagueRaceRecord } from '../server/leagueTypes';
import { DeterministicRaceSim, SIM_DT_MS, SIM_VERSION } from '../server/raceSim';

const NUM_RACES = 3;
const TOTAL_CLIENTS = 20;
const BEATS = 16; // 16 beats at 2 Hz = 8 seconds wall-clock, 48 race ticks total
const CIRCUITS = ['barein', 'monaco', 'spa'];

function makeEntrant(raceIdx: number, idx: number): LeagueRaceEntrantSnapshot {
  const colors = ['#e11d48', '#0284c7', '#16a34a', '#f59e0b', '#7c3aed', '#ec4899', '#14b8a6'];
  return {
    userId: `r${raceIdx}_u${idx}`,
    managerName: `Driver_${raceIdx}_${idx}`,
    teamName: `Team ${raceIdx + 1}-${idx + 1}`,
    teamColor: colors[idx % colors.length],
    secondaryColor: '#0f172a',
    accentColor: '#f8fafc',
    number: String(idx + 1),
    driverName: `Piloto ${idx + 1}`,
    gridPosition: idx + 1,
    driverPace: 68 + (idx % 12),
    driverPhysical: 70 + (idx % 10),
    carBonusSec: (idx % 5) * 0.15,
    reliabilityMitigation: 0.2,
    strategy: {
      setup: { aero: 55, tyrePressure: 21.8, suspension: 55, gearRatio: 55 },
      startCompound: idx % 3 === 0 ? 'S' : idx % 3 === 1 ? 'M' : 'H',
      nextCompound: 'H',
      startFuelLiters: 80,
      refuelTargetLiters: 75,
      updatedAt: Date.now(),
    },
  };
}

function makeRaceRecord(raceIdx: number, carCount: number): LeagueRaceRecord {
  const now = Date.now();
  const id = `loadtest_race_${raceIdx + 1}`;
  return {
    id,
    league_id: `loadtest_league_${raceIdx + 1}`,
    season_number: 1,
    round_number: 1,
    circuit_id: CIRCUITS[raceIdx % CIRCUITS.length],
    discipline: 'monoplazas',
    total_laps: 15,
    scheduled_start_at_utc: now,
    lobby_opens_at_utc: now - 60_000,
    timezone: 'UTC',
    status: 'running',
    actual_started_at_utc: now,
    finished_at_utc: null,
    last_tick: 0,
    sim_elapsed_ms: 0,
    tick_rate_hz: 2,
    sim_version: SIM_VERSION,
    rng_seed: `loadtest_seed_${raceIdx + 1}`,
    entrants: Array.from({ length: carCount }, (_, idx) => makeEntrant(raceIdx, idx)),
    settled: false,
    cancel_reason: null,
    updated_at: now,
  };
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

async function runLoadTest() {
  // Distribute 20 clients across 3 races: 7, 7, 6
  const clientsPerRace = [7, 7, 6];
  const sims = clientsPerRace.map((count, idx) => new DeterministicRaceSim(makeRaceRecord(idx, count)));

  // Spin up local ephemeral WebSocket server on 127.0.0.1 only
  const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise<void>((resolve) => wss.once('listening', () => resolve()));
  const addr = wss.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  const rooms = new Map<string, Set<WebSocket>>();
  wss.on('connection', (sock) => {
    sock.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data)) as { type?: string; raceId?: string };
        if (msg.type === 'race:join' && msg.raceId) {
          const key = `race:${msg.raceId}`;
          const set = rooms.get(key) ?? new Set<WebSocket>();
          set.add(sock);
          rooms.set(key, set);
        }
      } catch {
        // ignore invalid test messages
      }
    });
  });

  // Connect 20 real WebSocket clients
  interface ClientTracker {
    id: number;
    raceId: string;
    ws: WebSocket;
    ordersByTick: Map<number, string>;
    receivedTicks: number;
    bytesReceived: number;
  }

  const clients: ClientTracker[] = [];
  let clientCounter = 0;
  for (let r = 0; r < NUM_RACES; r++) {
    const raceId = sims[r].record.id;
    for (let c = 0; c < clientsPerRace[r]; c++) {
      const ws = new WebSocket(`ws://127.0.0.1:${port}`);
      const tracker: ClientTracker = {
        id: ++clientCounter,
        raceId,
        ws,
        ordersByTick: new Map(),
        receivedTicks: 0,
        bytesReceived: 0,
      };
      ws.on('message', (raw) => {
        const str = String(raw);
        tracker.bytesReceived += Buffer.byteLength(str, 'utf8');
        const msg = JSON.parse(str) as {
          type?: string;
          tick?: number;
          cars?: LeagueRaceCarSnapshot[];
        };
        if (msg.type === 'race:tick' && typeof msg.tick === 'number' && Array.isArray(msg.cars)) {
          tracker.receivedTicks += 1;
          const sig = [...msg.cars]
            .sort((a, b) => a.position - b.position)
            .map((car) => `${car.position}:${car.userId}`)
            .join('|');
          tracker.ordersByTick.set(msg.tick, sig);
        }
      });
      await new Promise<void>((resolve, reject) => {
        ws.once('open', () => {
          ws.send(JSON.stringify({ type: 'race:join', raceId }));
          resolve();
        });
        ws.once('error', reject);
      });
      clients.push(tracker);
    }
  }

  // Wait briefly for join messages to register
  await new Promise((r) => setTimeout(r, 120));

  const perRaceDurations: number[] = [];
  const beatDurations: number[] = [];
  const payloadSizes: number[] = [];
  const latencyTestTicks: { tick: number; simElapsedMs: number; serverNowUtc: number; cars: LeagueRaceCarSnapshot[] }[] = [];

  for (let beat = 1; beat <= BEATS; beat++) {
    const beatStart = performance.now();
    for (let r = 0; r < NUM_RACES; r++) {
      const sim = sims[r];
      const raceId = sim.record.id;
      const raceStart = performance.now();
      sim.step([]);
      const cars = sim.getPublicCars();
      const serverNowUtc = Date.now();
      const tickPayload = {
        type: 'race:tick',
        raceId,
        leagueId: sim.record.league_id,
        tick: sim.currentTick,
        simElapsedMs: sim.elapsedMs,
        weather: sim.currentWeather,
        cars,
        serverNowUtc,
      };
      const raw = JSON.stringify(tickPayload);
      const bytes = Buffer.byteLength(raw, 'utf8');
      payloadSizes.push(bytes);

      const roomClients = rooms.get(`race:${raceId}`);
      if (roomClients) {
        for (const sock of roomClients) {
          if (sock.readyState === WebSocket.OPEN) {
            sock.send(raw);
          }
        }
      }
      perRaceDurations.push(performance.now() - raceStart);

      if (r === 0) {
        latencyTestTicks.push({
          tick: sim.currentTick,
          simElapsedMs: sim.elapsedMs,
          serverNowUtc,
          cars,
        });
      }
    }
    beatDurations.push(performance.now() - beatStart);
    await new Promise((r) => setTimeout(r, SIM_DT_MS));
  }

  // Allow final in-flight WS frames to arrive
  await new Promise((r) => setTimeout(r, 150));

  // Verify order parity across all clients in each race
  let parityFailures = 0;
  for (const sim of sims) {
    const raceId = sim.record.id;
    const raceClients = clients.filter((c) => c.raceId === raceId);
    const ref = raceClients[0];
    for (let t = 1; t <= BEATS; t++) {
      const expected = ref.ordersByTick.get(t);
      if (!expected) {
        parityFailures += 1;
        continue;
      }
      for (const c of raceClients) {
        if (c.ordersByTick.get(t) !== expected) {
          parityFailures += 1;
        }
      }
    }
  }

  // Verify 300ms simulated latency + jitter smoothness on OnlineRaceSnapshotBuffer
  const buf = new OnlineRaceSnapshotBuffer();
  buf.reset('loadtest_race_1');
  const arrivalSchedule = latencyTestTicks.map((t, idx) => ({
    tick: t,
    // 300ms base latency with alternating jitter (0..120ms)
    arriveMs: idx * SIM_DT_MS + 300 + ((idx * 47) % 120),
  }));
  let nextArrivalIdx = 0;
  const totalSimMs = BEATS * SIM_DT_MS + 600;
  const targetCarId = latencyTestTicks[0].cars[0].userId;
  let prevSampleP: number | null = null;
  let backwardJumps = 0;
  let maxFrameStep = 0;
  let sampledFrames = 0;
  let visJumpTestPassed = false;

  for (let nowMs = 0; nowMs <= totalSimMs; nowMs += 16.67) {
    while (nextArrivalIdx < arrivalSchedule.length && arrivalSchedule[nextArrivalIdx].arriveMs <= nowMs) {
      const item = arrivalSchedule[nextArrivalIdx].tick;
      buf.push('loadtest_race_1', item.tick, item.simElapsedMs, item.serverNowUtc, item.cars);
      nextArrivalIdx += 1;
    }

    // Simulate a brief 2.6s background tab resume at t=5000ms
    if (Math.abs(nowMs - 5000) < 17) {
      buf.onVisibilityChange(true, nowMs);
      buf.onVisibilityChange(false, nowMs + 2600);
      const resynced = buf.sample(nowMs + 2600);
      visJumpTestPassed = Boolean(resynced && buf.getRenderSimMs() >= 0);
      prevSampleP = buf.sampleCarPose(targetCarId)?.progress ?? null;
      continue;
    }

    const snap = buf.sample(nowMs);
    if (!snap) continue;
    const pose = buf.sampleCarPose(targetCarId);
    if (!pose) continue;
    sampledFrames += 1;
    if (prevSampleP !== null) {
      const dp = shortestWrapDelta(prevSampleP, pose.progress);
      if (dp < -0.0005) backwardJumps += 1;
      if (dp > maxFrameStep) maxFrameStep = dp;
    }
    prevSampleP = pose.progress;
  }

  // Cleanup WS clients and server
  for (const c of clients) {
    c.ws.close();
  }
  await new Promise<void>((resolve) => wss.close(() => resolve()));

  const totalBytesSent = clients.reduce((acc, c) => acc + c.bytesReceived, 0);
  const testDurationSec = (BEATS * SIM_DT_MS) / 1000;
  const totalMessages = clients.reduce((acc, c) => acc + c.receivedTicks, 0);

  console.log('\n=== ONLINE 3-RACE / 20-CLIENT LOAD TEST (2 Hz, LOCAL ONLY) ===');
  console.log(`Races: ${NUM_RACES} | Total clients: ${TOTAL_CLIENTS} (${clientsPerRace.join(' / ')} per race) | Beats: ${BEATS} (${testDurationSec.toFixed(1)}s)`);
  console.log(`Tick budget: ${SIM_DT_MS} ms (2 Hz)`);
  console.log(`Per-race tick duration: avg=${avg(perRaceDurations).toFixed(2)} ms | p95=${percentile(perRaceDurations, 95).toFixed(2)} ms | max=${Math.max(...perRaceDurations).toFixed(2)} ms`);
  console.log(`All-3-races beat duration: avg=${avg(beatDurations).toFixed(2)} ms | p95=${percentile(beatDurations, 95).toFixed(2)} ms | max=${Math.max(...beatDurations).toFixed(2)} ms`);
  console.log(`Payload size (race:tick JSON): min=${Math.min(...payloadSizes)} B | avg=${Math.round(avg(payloadSizes))} B | max=${Math.max(...payloadSizes)} B`);
  console.log(`Total WS frames delivered: ${totalMessages} / ${TOTAL_CLIENTS * BEATS}`);
  console.log(`Total outbound bandwidth: ${(totalBytesSent / 1024 / testDurationSec).toFixed(2)} KB/s across all 20 clients`);
  console.log(`Order parity failures across clients: ${parityFailures}`);
  console.log(`300ms latency + jitter interpolation: frames=${sampledFrames} | backwardJumps=${backwardJumps} | maxFrameDelta=${(maxFrameStep * 100).toFixed(3)}% lap | backgroundResumeOk=${visJumpTestPassed}`);
  console.log('==============================================================\n');

  if (parityFailures > 0 || avg(beatDurations) >= SIM_DT_MS || backwardJumps > 0) {
    process.exitCode = 1;
  }
}

runLoadTest().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
