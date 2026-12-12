import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { audioEngine } from '../audio/rockAudioEngine';
import { useGame } from '../context/GameContext';
import {
  afterDraw,
  buildProceduralF1Car,
  detectSoftwareGl,
  disposeObject3D,
  ProceduralF1Handle,
} from '../three/f1Builder';
import {
  attachCarIntroFX,
  buildMostWantedHighway,
  createIntroParticles,
  IntroCarFX,
} from '../three/introTrackBuilder';
import { CarLivery } from '../types';

const INTRO_CAR_SPECS: {
  livery: CarLivery;
  laneX: number;
  startZ: number;
  speed: number;
  isHero: boolean;
}[] = [
  {
    // Coche Héroe #27 (estilo Blacklist M3 GTR / Apex Obsidian-Amber-Cyan)
    livery: {
      primaryColor: '#e2e8f0',
      secondaryColor: '#0b0e16',
      accentColor: '#f59e0b',
      number: '27',
      finish: 'brillo',
    },
    laneX: -1.9,
    startZ: 72,
    speed: 1.06,
    isHero: true,
  },
  {
    livery: {
      primaryColor: '#dc2626',
      secondaryColor: '#11121a',
      accentColor: '#fbbf24',
      number: '16',
      finish: 'brillo',
    },
    laneX: 2.3,
    startZ: 64,
    speed: 0.99,
    isHero: false,
  },
  {
    livery: {
      primaryColor: '#1d4ed8',
      secondaryColor: '#090d16',
      accentColor: '#38bdf8',
      number: '1',
      finish: 'brillo',
    },
    laneX: 5.1,
    startZ: 60,
    speed: 0.96,
    isHero: false,
  },
  {
    livery: {
      primaryColor: '#059669',
      secondaryColor: '#0b0f14',
      accentColor: '#fde047',
      number: '14',
      finish: 'carbono',
    },
    laneX: -4.9,
    startZ: 68,
    speed: 0.94,
    isHero: false,
  },
  {
    livery: {
      primaryColor: '#ea580c',
      secondaryColor: '#14131c',
      accentColor: '#00f7ff',
      number: '4',
      finish: 'brillo',
    },
    laneX: 0.3,
    startZ: 78,
    speed: 0.92,
    isHero: false,
  },
];

interface IntroCutHud {
  tag: string;
  headline: string;
  speedKmh: number;
  slowMo: boolean;
}

function getCutHud(sec: number): IntroCutHud {
  if (sec < 1.8) {
    return { tag: 'SECTOR 01 · ROCKPORT NIGHT', headline: 'MOTOR EN TEMPERATURA', speedKmh: 0, slowMo: false };
  }
  if (sec < 3.5) {
    return { tag: 'PARRILLA DE SALIDA', headline: 'CONTROL DE LANZAMIENTO', speedKmh: 48, slowMo: false };
  }
  if (sec < 5.4) {
    return { tag: 'LIGHTS OUT', headline: 'ACELERACIÓN MÁXIMA', speedKmh: 268, slowMo: false };
  }
  if (sec < 7.2) {
    return { tag: 'TÚNEL EXPRESSWAY', headline: 'DUELO RUEDA A RUEDA', speedKmh: 318, slowMo: false };
  }
  if (sec < 9.0) {
    return { tag: 'BLACKLIST OVERDRIVE', headline: 'ADELANTAMIENTO CRÍTICO', speedKmh: 334, slowMo: sec > 7.35 && sec < 8.6 };
  }
  return { tag: 'LIVE BROADCAST', headline: 'LISTOS PARA CORRER', speedKmh: 342, slowMo: false };
}

export function AuthIntroScreen() {
  const {
    account,
    isAuthenticated,
    introReplayNonce,
    settings,
    updateSettings,
    setSettingsOpen,
    setMusicEnergyMode,
    replayIntro,
    loginAccount,
    registerAccount,
    setView,
  } = useGame();

  const mountRef = useRef<HTMLDivElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);

  const [phase, setPhase] = useState<'intro' | 'auth'>('intro');
  const [lightsLit, setLightsLit] = useState(0);
  const [lightsOut, setLightsOut] = useState(false);
  const [showRadio, setShowRadio] = useState(false);
  const [showTitle, setShowTitle] = useState(false);
  const [progress, setProgress] = useState(0);
  const [cutHud, setCutHud] = useState<IntroCutHud>(() => getCutHud(0));
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  // Auth form states
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [loginUser, setLoginUser] = useState(isAuthenticated ? account.username : '');
  const [loginPass, setLoginPass] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [regUser, setRegUser] = useState('');
  const [regTeam, setRegTeam] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regPass2, setRegPass2] = useState('');
  const [regTerms, setRegTerms] = useState(false);
  const [regErr, setRegErr] = useState('');

  const loopModeRef = useRef(false);
  const audioEnabledRef = useRef(settings.audioEnabled);
  audioEnabledRef.current = settings.audioEnabled;

  const triggerFlash = (strength = 0.9, durationMs = 200) => {
    if (!flashRef.current) return;
    flashRef.current.style.opacity = String(strength);
    window.setTimeout(() => {
      if (flashRef.current) flashRef.current.style.opacity = '0';
    }, durationMs);
  };

  const enterAuthMode = () => {
    if (loopModeRef.current) return;
    loopModeRef.current = true;
    setMusicEnergyMode('paddock');
    audioEngine.playShutterFlash(audioEnabledRef.current);
    triggerFlash(0.92, 240);
    setPhase('auth');
  };

  const handleRestartIntro = () => {
    loopModeRef.current = false;
    setPhase('intro');
    setLightsLit(0);
    setLightsOut(false);
    setShowRadio(false);
    setShowTitle(false);
    setProgress(0);
    setCutHud(getCutHud(0));
  };

  // Reiniciar secuencia cuando se pulsa Repetir Intro desde Ajustes/Logout
  useEffect(() => {
    handleRestartIntro();
  }, [introReplayNonce]);

  // Temporización de audio rock, semáforo, flashes, radio y transición al Login (11.4s)
  useEffect(() => {
    if (phase !== 'intro') return;
    setMusicEnergyMode('tension');

    const timers: number[] = [];
    const sfxOn = () => audioEnabledRef.current;

    timers.push(window.setTimeout(() => setShowRadio(true), 450));
    timers.push(window.setTimeout(() => { setLightsLit(1); audioEngine.playStartLightBeep(sfxOn(), false); }, 700));
    timers.push(window.setTimeout(() => { setLightsLit(2); audioEngine.playStartLightBeep(sfxOn(), false); }, 1250));
    timers.push(window.setTimeout(() => {
      setLightsLit(3);
      audioEngine.playShutterFlash(sfxOn());
      audioEngine.playStartLightBeep(sfxOn(), false);
    }, 1800));
    timers.push(window.setTimeout(() => { setLightsLit(4); audioEngine.playStartLightBeep(sfxOn(), false); }, 2350));
    timers.push(window.setTimeout(() => { setLightsLit(5); audioEngine.playStartLightBeep(sfxOn(), false); }, 2900));

    // LIGHTS OUT + DROP DE ROCK INTENSO + RUGIDO DE MOTOR
    timers.push(
      window.setTimeout(() => {
        setLightsOut(true);
        setShowRadio(false);
        setMusicEnergyMode('drop');
        audioEngine.playStartLightBeep(sfxOn(), true);
        audioEngine.playShutterFlash(sfxOn());
        audioEngine.playEngineLaunch(sfxOn());
      }, 3500)
    );

    // Corte 4: Túnel Expressway
    timers.push(
      window.setTimeout(() => {
        audioEngine.playShutterFlash(sfxOn());
      }, 5400)
    );

    // Corte 5: Bullet-Time Slow-Mo
    timers.push(
      window.setTimeout(() => {
        audioEngine.playShutterFlash(sfxOn());
        audioEngine.playBulletTimeDrop(sfxOn());
      }, 7200)
    );

    // Corte 6: Flyby Doppler + Impacto de Título
    timers.push(
      window.setTimeout(() => {
        audioEngine.playShutterFlash(sfxOn());
        audioEngine.playFlybyWhoosh(sfxOn());
      }, 9000)
    );
    timers.push(window.setTimeout(() => setShowTitle(true), 9450));
    timers.push(window.setTimeout(() => enterAuthMode(), 11400));

    const startMs = performance.now();
    const progId = window.setInterval(() => {
      const sec = (performance.now() - startMs) / 1000;
      const pct = Math.min(100, (sec / 11.2) * 100);
      setProgress(pct);
      setCutHud(getCutHud(sec));
      if (pct >= 100) window.clearInterval(progId);
    }, 55);

    return () => {
      timers.forEach((id) => clearTimeout(id));
      clearInterval(progId);
    };
  }, [phase, introReplayNonce]);

  // Atajos de teclado para saltar intro
  useEffect(() => {
    if (phase !== 'intro') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        enterAuthMode();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  // Escena Three.js Most Wanted 2005 (Wet Asphalt + Sodium Tunnels + Bloom + Bullet-Time + Particles)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    const isSoftwareGl = detectSoftwareGl();
    const useBloom = !isSoftwareGl && settings.quality3D !== 'rendimiento';

    let w = Math.max(container.clientWidth, 320);
    let h = Math.max(container.clientHeight, 260);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio, settings.quality3D === 'alta' ? 2 : 1.5)
    );
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0908);
    scene.fog = new THREE.FogExp2(0x130e0a, 0.0115);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(56, w / h, 0.25, 340);
    camera.position.set(-2.2, 0.6, 70);

    // Iluminación cálida de atardecer Rockport + contra-luz cian de acero
    const hemi = new THREE.HemisphereLight(0xffb86c, 0x111521, 0.72);
    scene.add(hemi);

    const duskSun = new THREE.DirectionalLight(0xffa94d, 2.2);
    duskSun.position.set(-16, 18, 12);
    if (!isSoftwareGl) {
      duskSun.castShadow = true;
      duskSun.shadow.mapSize.set(1024, 1024);
      duskSun.shadow.camera.left = -28;
      duskSun.shadow.camera.right = 28;
      duskSun.shadow.camera.top = 28;
      duskSun.shadow.camera.bottom = -28;
      duskSun.shadow.bias = -0.0005;
    }
    scene.add(duskSun);

    const steelRim = new THREE.DirectionalLight(0x38bdf8, 1.35);
    steelRim.position.set(14, 7, -40);
    scene.add(steelRim);

    // Autopista húmeda + túnel luminoso + skyline nocturno
    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    buildMostWantedHighway(scene, maxAniso);

    // 5 Monoplazas con escapes, faros y discos incandescentes
    const cars: {
      handle: ProceduralF1Handle;
      fx: IntroCarFX;
      laneX: number;
      startZ: number;
      speed: number;
      isHero: boolean;
      idx: number;
    }[] = INTRO_CAR_SPECS.map((cfg, idx) => {
      const handle = buildProceduralF1Car(cfg.livery);
      handle.group.rotation.y = Math.PI;
      handle.group.position.set(cfg.laneX, 0.015, cfg.startZ);
      const fx = attachCarIntroFX(handle.group, cfg.isHero);
      scene.add(handle.group);
      return {
        handle,
        fx,
        laneX: cfg.laneX,
        startZ: cfg.startZ,
        speed: cfg.speed,
        isHero: cfg.isHero,
        idx,
      };
    });

    const particles = createIntroParticles(scene);

    // Post-procesado NFSMW Bloom en GPU (omitido automáticamente en software WebGL)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (useBloom) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.56, 0.42, 0.82);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const timer = new THREE.Timer();
    timer.connect(document);

    const tick = () => {
      if (disposed) return;
      timer.update();
      const rawDt = Math.min(timer.getDelta(), 0.08);
      const elapsed = timer.getElapsed();
      const isLoop = loopModeRef.current;

      // Speed-Ramp estilo NFSMW (Bullet-Time en el adelantamiento 7.35s - 8.6s)
      let timeScale = 1.0;
      if (!isLoop) {
        if (elapsed < 1.8) timeScale = 0.05;
        else if (elapsed < 3.5) timeScale = 0.16;
        else if (elapsed >= 7.35 && elapsed <= 8.6) timeScale = 0.22;
        else if (elapsed > 8.6) timeScale = 1.28;
      } else {
        timeScale = 0.85;
      }

      const simDt = rawDt * timeScale;
      const burnoutIntensity = !isLoop && elapsed >= 1.7 && elapsed < 3.9 ? 1.0 : 0.0;
      const speedStretch = isLoop ? 0.72 : elapsed < 3.5 ? 0.1 : timeScale < 0.4 ? 0.45 : 1.0;

      // Avanzar coches por la autopista
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        const moveZ = c.speed * 56 * simDt;
        c.handle.group.position.z -= moveZ;

        // Adelantamiento del coche héroe (#27) entre t=5.4 y t=8.5
        const targetLane =
          c.isHero && !isLoop && elapsed > 5.4 ? -0.35 + Math.sin(elapsed * 1.4) * 0.45 : c.laneX;
        c.handle.group.position.x = THREE.MathUtils.damp(
          c.handle.group.position.x,
          targetLane + Math.sin(elapsed * 2.2 + c.idx) * 0.18,
          4.5,
          rawDt
        );

        // Girar ruedas incluso durante el burnout inicial
        const wheelSpin = burnoutIntensity > 0.5 ? rawDt * 28 : moveZ * 1.6;
        for (let wi = 0; wi < c.handle.wheelMeshes.length; wi++) {
          c.handle.wheelMeshes[wi].rotation.x += wheelSpin;
        }

        // Llamas de escape en aceleración o cambios
        const showFlame =
          (burnoutIntensity > 0.5 && Math.sin(elapsed * 42 + c.idx) > 0.2) ||
          (!isLoop && elapsed >= 3.5 && elapsed <= 5.2 && Math.sin(elapsed * 30 + c.idx) > -0.1) ||
          (c.isHero && Math.sin(elapsed * 26) > 0.72);
        c.fx.flameLeft.visible = showFlame;
        c.fx.flameRight.visible = showFlame;
        if (showFlame) {
          const fl = 0.7 + Math.random() * 0.75;
          c.fx.flameLeft.scale.set(1, 1, fl);
          c.fx.flameRight.scale.set(1, 1, fl);
        }

        // Discos incandescentes sutiles al preparar salida o en slow-mo
        const brakeGlow = !isLoop && elapsed < 3.4 ? 0.65 : 0.08;
        c.fx.brakeDiscs.forEach((d) => {
          (d.material as THREE.MeshBasicMaterial).opacity = brakeGlow;
        });

        // Recirculación infinita dentro del corredor de 750m
        if (c.handle.group.position.z < -620) {
          c.handle.group.position.z += 700;
        }
      }

      const hero = cars[0].handle.group;
      const hx = hero.position.x;
      const hz = hero.position.z;

      // Coreografía de cámara NFSMW 2005 + Damping en FOV y Roll
      let targetFov = 56;
      let targetRoll = 0;

      if (isLoop) {
        const orbitAngle = elapsed * 0.24;
        camera.position.set(
          hx + Math.sin(orbitAngle) * 7.8,
          1.95 + Math.sin(elapsed * 0.35) * 0.55,
          hz + Math.cos(orbitAngle) * 7.2 + 2.5
        );
        camera.lookAt(hx, 0.45, hz - 3.5);
        targetFov = 58;
      } else if (elapsed < 1.8) {
        // Corte 1: Primer plano bajo a la rueda delantera izquierda con Dutch tilt
        const t = elapsed / 1.8;
        camera.position.set(hx - 2.15 + t * 0.55, 0.42 + t * 0.14, hz - 1.75 + t * 0.9);
        camera.lookAt(hx + 0.1, 0.52, hz + 0.9);
        targetFov = 46;
        targetRoll = 0.11;
      } else if (elapsed < 3.5) {
        // Corte 2: Zaga agresiva con humo de burnout y llamas
        const t = (elapsed - 1.8) / 1.7;
        camera.position.set(hx + 1.45 - t * 0.7, 0.58 + t * 0.15, hz + 4.1 - t * 0.5);
        camera.lookAt(hx, 0.48, hz - 2.2);
        targetFov = 54;
        targetRoll = -0.07;
      } else if (elapsed < 5.4) {
        // Corte 3: Lights Out Launch (retroceso rápido rasante + punch de FOV)
        const t = (elapsed - 3.5) / 1.9;
        camera.position.set(hx + Math.sin(t * 4) * 0.5, 0.68 + t * 0.65, hz + 4.2 + t * 5.2);
        camera.lookAt(hx, 0.45, hz - 6);
        targetFov = 56 + t * 24;
        targetRoll = Math.sin(t * Math.PI) * 0.05;
      } else if (elapsed < 7.2) {
        // Corte 4: Tracking lateral dentro del túnel luminoso
        const t = (elapsed - 5.4) / 1.8;
        camera.position.set(hx - 4.8 + t * 1.4, 0.92, hz - 2.6 + t * 4.5);
        camera.lookAt(hx + 1.2, 0.48, hz - 1.5);
        targetFov = 74;
        targetRoll = -0.08;
      } else if (elapsed < 9.0) {
        // Corte 5: Arco de cámara en Bullet-Time Slow-Mo alrededor del adelantamiento
        const t = (elapsed - 7.2) / 1.8;
        const angle = -0.6 + t * 1.85;
        camera.position.set(
          hx + Math.sin(angle) * 6.4,
          3.8 - t * 2.2,
          hz - Math.cos(angle) * 6.8
        );
        camera.lookAt(hx, 0.48, hz);
        targetFov = 62 - Math.sin(t * Math.PI) * 10;
        targetRoll = 0.04;
      } else {
        // Corte 6: Cámara fija en asfalto para Flyby Doppler atronador
        const t = Math.min(1, (elapsed - 9.0) / 2.2);
        const anchorZ = cars[0].handle.group.position.z - 12 + t * 22;
        camera.position.set(2.8, 0.52, anchorZ);
        camera.lookAt(hx, 0.48, hz);
        targetFov = 76;
        targetRoll = -0.05;
      }

      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, rawDt);
      camera.updateProjectionMatrix();
      camera.rotation.z = THREE.MathUtils.damp(camera.rotation.z, targetRoll, 8, rawDt);

      particles.update(
        simDt,
        elapsed,
        cars.map((c) => ({ group: c.handle.group, speedFactor: c.speed })),
        burnoutIntensity,
        speedStretch,
        camera.position
      );

      // Flashes de obturador de cámara NFSMW en los cortes exactos
      if (!isLoop && flashRef.current) {
        const flashTimes = [1.8, 3.5, 5.4, 7.2, 9.0];
        let intensity = 0;
        for (let fi = 0; fi < flashTimes.length; fi++) {
          const ft = flashTimes[fi];
          if (elapsed >= ft - 0.02 && elapsed < ft + 0.18) {
            const p = (elapsed - (ft - 0.02)) / 0.2;
            const pulse = p < 0.18 ? p / 0.18 : 1 - (p - 0.18) / 0.82;
            intensity = Math.max(intensity, pulse);
          }
        }
        flashRef.current.style.opacity = String(Math.min(0.92, intensity * 0.88));
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(
          renderer,
          tick,
          (id) => {
            timerId = id;
          },
          () => disposed
        );
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(
        renderer,
        tick,
        (id) => {
          timerId = id;
        },
        () => disposed
      );
    } else {
      rafId = requestAnimationFrame(tick);
    }

    const onResize = () => {
      if (!container || disposed) return;
      w = Math.max(container.clientWidth, 320);
      h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      timer.dispose();
      composer?.dispose();
      disposeObject3D(scene);
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [introReplayNonce, settings.quality3D]);

  const handleUnlockAudioClick = async () => {
    await audioEngine.unlock();
    setAudioUnlocked(true);
    if (!settings.audioEnabled) {
      updateSettings({ audioEnabled: true });
    } else if (settings.musicSource === 'rock_synth') {
      audioEngine.startRock();
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setLoginErr('');
    setSubmitting(true);
    try {
      const res = await loginAccount(loginUser, loginPass);
      if (!res.ok) setLoginErr(res.error ?? 'Error al iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setRegErr('');
    if (regPass.length < 8 || !/[A-Za-z]/.test(regPass) || !/\d/.test(regPass)) {
      setRegErr('La contraseña debe tener al menos 8 caracteres combinando letras y números.');
      return;
    }
    if (regPass !== regPass2) {
      setRegErr('Las contraseñas no coinciden.');
      return;
    }
    if (!regTerms) {
      setRegErr('Debes aceptar los términos y condiciones.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await registerAccount({
        username: regUser,
        teamName: regTeam,
        email: regEmail,
        password: regPass,
      });
      if (!res.ok) setRegErr(res.error ?? 'No se pudo completar el registro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-[#070809] text-[#eef1f4]"
      onPointerDown={async () => {
        if (!audioUnlocked) {
          await audioEngine.unlock();
          setAudioUnlocked(true);
          if (settings.audioEnabled && settings.musicSource === 'rock_synth') {
            audioEngine.startRock();
          }
        }
      }}
    >
      {/* Lienzo 3D continuo (Intro Most Wanted -> Bucle nocturno detrás del Login) */}
      <div
        ref={mountRef}
        className={`absolute inset-0 transition-opacity duration-700 ${
          phase === 'auth' ? 'opacity-60' : 'opacity-100'
        }`}
      />

      {/* Grano/viñeta cinematográfica sepia-obsidiana estilo PS2 Most Wanted */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 36%, rgba(8,6,4,0.88) 100%)',
        }}
      />

      {/* Flash blanco de obturador de cámara en cortes */}
      <div
        ref={flashRef}
        className="pointer-events-none absolute inset-0 bg-white opacity-0 transition-opacity duration-75 z-30"
      />

      {/* CAPA INTRO CINEMÁTICA ESTILO MOST WANTED 2005 */}
      {phase === 'intro' && (
        <div className="absolute inset-0 z-10 flex flex-col justify-between pointer-events-none">
          {/* Barras de cine dinámicas (10vh en tensión -> 5.5vh tras salida) */}
          <div
            className={`absolute top-0 left-0 right-0 bg-black transition-all duration-700 ${
              lightsOut ? 'h-[5.5vh]' : 'h-[10.5vh]'
            }`}
          />
          <div
            className={`absolute bottom-0 left-0 right-0 bg-black transition-all duration-700 ${
              lightsOut ? 'h-[5.5vh]' : 'h-[10.5vh]'
            }`}
          />

          {/* HUD superior de la Intro */}
          <div className="relative z-20 flex items-center justify-between px-6 sm:px-14 pt-6 pointer-events-auto">
            <div className="flex items-center gap-4">
              <div className="font-display-lg text-lg sm:text-xl tracking-[0.2em] uppercase">
                MS <span className="text-[#f59e0b]">MANAGER</span>
              </div>
              <span className="hidden sm:inline font-data-mono text-[10px] tracking-[0.22em] text-[#f59e0b]/85 uppercase">
                {cutHud.tag}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (!settings.audioEnabled || !audioUnlocked) {
                    handleUnlockAudioClick();
                  } else {
                    updateSettings({ audioEnabled: false });
                  }
                }}
                className="px-3.5 py-2 border border-white/25 bg-[#0b0d12]/92 font-data-mono text-[11px] uppercase tracking-wider text-[#e2e8f0] hover:border-[#f59e0b] cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm text-[#f59e0b]">
                  {settings.audioEnabled && audioUnlocked ? 'graphic_eq' : 'volume_up'}
                </span>
                {!settings.audioEnabled
                  ? 'Audio / OFF'
                  : audioUnlocked
                    ? 'Rock OST / ON'
                    : 'Activar Rock OST'}
              </button>
              <button
                type="button"
                onClick={enterAuthMode}
                className="px-4 py-2 border border-[#f59e0b]/70 bg-[#0b0d12]/92 font-data-mono text-[11px] uppercase tracking-wider text-[#f59e0b] hover:bg-[#f59e0b] hover:text-[#120d04] cursor-pointer transition-colors"
              >
                Saltar →
              </button>
            </div>
          </div>

          {/* Semáforo de salida + Aviso de Slow-Mo */}
          <div className="relative z-20 flex flex-col items-center gap-3">
            <div
              className={`flex gap-2.5 sm:gap-4 transition-all duration-700 ${
                lightsOut ? '-translate-y-24 opacity-0' : 'opacity-100'
              }`}
            >
              {[1, 2, 3, 4, 5].map((pod) => {
                const isOn = lightsLit >= pod && !lightsOut;
                return (
                  <div
                    key={pod}
                    className="w-9 sm:w-14 grid gap-2 p-2 bg-[#0b0c0e] border border-[#2c313a] rounded-md"
                  >
                    {[0, 1].map((lamp) => (
                      <span
                        key={lamp}
                        className={`aspect-square rounded-full transition-all duration-75 ${
                          isOn
                            ? 'bg-[#ff3b2a] shadow-[0_0_24px_6px_rgba(255,59,42,0.75)]'
                            : 'bg-[#2a1411]'
                        }`}
                      />
                    ))}
                  </div>
                );
              })}
            </div>

            {cutHud.slowMo && (
              <div className="px-4 py-1 bg-[#f59e0b]/95 text-[#0d0a04] font-display-lg text-xs tracking-[0.28em] uppercase">
                SPEEDBREAKER · 0.22× SLOW-MO
              </div>
            )}
          </div>

          {/* Impacto de Título Final estilo Blacklist */}
          {showTitle && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 z-20">
              <div className="w-48 h-[2px] bg-[#f59e0b] mb-4" />
              <h1 className="font-display-lg text-4xl sm:text-7xl tracking-[0.16em] uppercase text-white drop-shadow-[0_10px_35px_rgba(0,0,0,0.95)]">
                MS <span className="text-[#f59e0b]">MANAGER</span>
              </h1>
              <p className="font-data-mono text-xs sm:text-sm tracking-[0.34em] uppercase text-[#fde68a] mt-3">
                BLACKLIST EDITION · RACING TEAM MANAGEMENT
              </p>
              <div className="w-48 h-[2px] bg-[#f59e0b] mt-4" />
            </div>
          )}

          {/* Radio, Telemetría de Velocidad y Barra inferior */}
          <div className="relative z-20 px-6 sm:px-14 pb-9 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div
                className={`max-w-lg pl-3.5 py-1 border-l-2 border-[#f59e0b] transition-opacity duration-400 ${
                  showRadio ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <span className="font-data-mono text-[10px] tracking-widest text-[#f59e0b] block">
                  RUTHERFORD / RADIO DEL MURO
                </span>
                <p className="font-data-mono text-xs sm:text-sm text-[#e2e8f0] mt-0.5">
                  «Sin frenos. Sin límites. Haz que toda la parrilla recuerde tu nombre.»
                </p>
              </div>

              <div className="text-left sm:text-right">
                <span className="font-data-mono text-[10px] tracking-[0.2em] text-[#f59e0b] uppercase block">
                  {cutHud.headline}
                </span>
                <span className="font-display-lg text-2xl sm:text-3xl text-white tabular-nums">
                  {cutHud.speedKmh}{' '}
                  <span className="text-xs font-data-mono text-[#94a3b8]">KM/H</span>
                </span>
              </div>
            </div>

            <div className="max-w-md mx-auto space-y-1.5">
              <div className="h-[3px] bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-[#f59e0b] transition-all duration-75"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-center font-data-mono text-[10px] uppercase tracking-[0.24em] text-[#9aa5b4]">
                PULSA ESPACIO O HAZ CLIC PARA ACTIVAR AUDIO / SALTAR
              </p>
            </div>
          </div>
        </div>
      )}

      {/* FORMULARIO LOGIN / REGISTRO SOBRE AUTOPISTA EN BUCLE */}
      {phase === 'auth' && (
        <div className="relative z-20 min-h-screen w-full flex items-center justify-center lg:justify-end px-5 sm:px-12 lg:pr-28 py-8">
          <div className="w-full max-w-[420px] bg-[#0a0c10]/94 border border-[#f59e0b]/55 p-7 sm:p-8 shadow-[0_24px_75px_rgba(0,0,0,0.72)] space-y-6">
            <div className="text-center space-y-1">
              <h1 className="font-display-lg text-2xl sm:text-3xl tracking-[0.18em] uppercase text-white">
                MS <span className="text-[#f59e0b]">MANAGER</span>
              </h1>
              <p className="font-data-mono text-[10.5px] tracking-[0.16em] uppercase text-[#8b95a3]">
                Racing Team Management
              </p>
            </div>

            {/* Pestañas Iniciar Sesión / Registrarse */}
            <div className="grid grid-cols-2 border-b border-[#3a4048]">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setLoginErr('');
                }}
                className={`py-3 font-data-mono text-xs uppercase tracking-wider cursor-pointer border-b-2 transition-colors ${
                  authTab === 'login'
                    ? 'text-[#f59e0b] border-[#f59e0b]'
                    : 'text-[#8b95a3] border-transparent hover:text-white'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register');
                  setRegErr('');
                }}
                className={`py-3 font-data-mono text-xs uppercase tracking-wider cursor-pointer border-b-2 transition-colors ${
                  authTab === 'register'
                    ? 'text-[#f59e0b] border-[#f59e0b]'
                    : 'text-[#8b95a3] border-transparent hover:text-white'
                }`}
              >
                Registrarse
              </button>
            </div>

            {authTab === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <input
                  type="text"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="Nombre de usuario"
                  autoComplete="username"
                  required
                  className="w-full bg-[#14161a] border border-[#3a4048] focus:border-[#f59e0b] px-3.5 py-3 text-sm text-white outline-none"
                />
                <input
                  type="password"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="Contraseña"
                  autoComplete="current-password"
                  required
                  className="w-full bg-[#14161a] border border-[#3a4048] focus:border-[#f59e0b] px-3.5 py-3 text-sm text-white outline-none"
                />
                {loginErr && (
                  <p className="font-data-mono text-xs text-[#e05252] text-center">{loginErr}</p>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 border border-[#f59e0b] text-[#f59e0b] hover:bg-[#f59e0b] hover:text-[#140e04] disabled:opacity-50 font-data-mono text-xs uppercase tracking-widest cursor-pointer transition-colors"
                >
                  {submitting ? 'Verificando...' : 'Entrar al Paddock'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <input
                  type="text"
                  value={regUser}
                  onChange={(e) => setRegUser(e.target.value)}
                  placeholder="Nombre de usuario (mín. 3 caracteres)"
                  autoComplete="username"
                  minLength={3}
                  maxLength={28}
                  required
                  className="w-full bg-[#14161a] border border-[#3a4048] focus:border-[#f59e0b] px-3.5 py-2.5 text-sm text-white outline-none"
                />
                <input
                  type="text"
                  value={regTeam}
                  onChange={(e) => setRegTeam(e.target.value)}
                  placeholder="Nombre del equipo"
                  minLength={2}
                  maxLength={40}
                  required
                  className="w-full bg-[#14161a] border border-[#3a4048] focus:border-[#f59e0b] px-3.5 py-2.5 text-sm text-white outline-none"
                />
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Email (opcional, protegido)"
                  autoComplete="email"
                  maxLength={120}
                  className="w-full bg-[#14161a] border border-[#3a4048] focus:border-[#f59e0b] px-3.5 py-2.5 text-sm text-white outline-none"
                />
                <input
                  type="password"
                  value={regPass}
                  onChange={(e) => setRegPass(e.target.value)}
                  placeholder="Contraseña (mín. 8 caracteres, letras y números)"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  className="w-full bg-[#14161a] border border-[#3a4048] focus:border-[#f59e0b] px-3.5 py-2.5 text-sm text-white outline-none"
                />
                <input
                  type="password"
                  value={regPass2}
                  onChange={(e) => setRegPass2(e.target.value)}
                  placeholder="Confirmar contraseña"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  className="w-full bg-[#14161a] border border-[#3a4048] focus:border-[#f59e0b] px-3.5 py-2.5 text-sm text-white outline-none"
                />
                <label className="flex items-center gap-2 font-data-mono text-[11px] text-[#8b95a3] pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regTerms}
                    onChange={(e) => setRegTerms(e.target.checked)}
                    required
                  />
                  Acepto los términos y condiciones
                </label>
                {regErr && (
                  <p className="font-data-mono text-xs text-[#e05252] text-center">{regErr}</p>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 border border-[#f59e0b] text-[#f59e0b] hover:bg-[#f59e0b] hover:text-[#140e04] disabled:opacity-50 font-data-mono text-xs uppercase tracking-widest cursor-pointer transition-colors"
                >
                  {submitting ? 'Registrando...' : 'Crear cuenta'}
                </button>
              </form>
            )}

            {/* Barra inferior de utilidades en Login */}
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10px] font-data-mono text-[#8b95a3]">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex items-center gap-1 hover:text-[#f59e0b] cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">settings</span>
                AJUSTES / AUDIO
              </button>
              <button
                type="button"
                onClick={replayIntro}
                className="flex items-center gap-1 hover:text-primary-fixed-dim cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">replay</span>
                VER INTRO 3D
              </button>
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => setView('main_menu')}
                  className="text-primary-fixed-dim hover:underline cursor-pointer"
                >
                  VOLVER AL MENÚ →
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
