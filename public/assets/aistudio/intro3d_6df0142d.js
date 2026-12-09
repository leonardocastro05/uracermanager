/**
 * MS Manager - Intro cinemática 3D para el login
 * Adaptado del beta de MS Manager: se quita todo lo relacionado con el
 * vídeo de introducción (aquí no hay vídeo previo, se entra directo en 3D)
 * y al terminar la cinemática se pasa a modo bucle de fondo detrás del
 * formulario de login/register.
 */

class CinematicIntro3D {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.cars = [];
        this.animationId = null;
        this.startTime = 0;
        this.isRunning = false;
        this.titleShown = false;

        this.targetFPS = 60;
        this.lastFrameTime = 0;
        this.frameInterval = 1000 / this.targetFPS;

        this.introDuration = 7000; // 7 segundos
        this.flashTimes = [1.5, 3.0, 4.5];

        this.canvas = null;
        this.introScreen = document.getElementById('intro-screen');
        this.authScreen = document.getElementById('auth-screen');
        this.loadingProgress = document.getElementById('loading-progress');
        this.loadingText = document.getElementById('loading-text');

        this.loadingMessages = [
            'Cargando circuito...',
            'Preparando monoplazas...',
            'Verificando telemetría...',
            'Posicionando en parrilla...',
            'Calentando neumáticos...',
            '¡LUCES APAGADAS!'
        ];

        this.progress = 0;
        this.isLoopMode = false;
    }

    async init() {
        if (typeof THREE === 'undefined') {
            console.warn('Three.js no cargó, usando fallback CSS');
            this.fallbackToCSSIntro();
            return;
        }

        try {
            this.setupRenderer();
            this.setupScene();
            this.setupCamera();
            this.setupLighting();
            this.createTrack();
            this.createFinishLine();
            this.createCars();
            this.bindEvents();
            this.start();
            this.startLoading();
        } catch (error) {
            console.error('Error en la intro 3D:', error);
            this.fallbackToCSSIntro();
        }
    }

    setupRenderer() {
        this.canvas = document.getElementById('intro-canvas');
        if (!this.canvas) {
            this.canvas = document.createElement('canvas');
            this.canvas.id = 'intro-canvas';
            this.introScreen.insertBefore(this.canvas, this.introScreen.firstChild);
        }

        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
            stencil: false,
            depth: true
        });

        const pixelRatio = Math.min(window.devicePixelRatio, 1.5);
        this.renderer.setPixelRatio(pixelRatio);
        this.renderer.setSize(window.innerWidth, window.innerHeight);

        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.BasicShadowMap;

        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;
    }

    setupScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x070809);
        this.scene.fog = new THREE.Fog(0x070809, 40, 120);
    }

    setupCamera() {
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.5,
            200
        );
        this.camera.position.set(0, 3, -10);
        this.camera.lookAt(0, 0, 10);
    }

    setupLighting() {
        const ambient = new THREE.AmbientLight(0x404060, 0.8);
        this.scene.add(ambient);

        const sun = new THREE.DirectionalLight(0xffffff, 1.5);
        sun.position.set(-5, 15, -5);
        sun.castShadow = true;
        sun.shadow.camera.left = -20;
        sun.shadow.camera.right = 20;
        sun.shadow.camera.top = 20;
        sun.shadow.camera.bottom = -20;
        sun.shadow.camera.near = 1;
        sun.shadow.camera.far = 50;
        sun.shadow.mapSize.width = 1024;
        sun.shadow.mapSize.height = 1024;
        sun.shadow.bias = -0.001;
        this.scene.add(sun);

        const backLight = new THREE.DirectionalLight(0x4488ff, 0.5);
        backLight.position.set(0, 5, 20);
        this.scene.add(backLight);

        // Luz de acento ámbar en vez del rojo original, para casar con
        // la identidad visual del resto del juego.
        const amberLight = new THREE.PointLight(0xd9a441, 0.8, 30);
        amberLight.position.set(0, 2, 25);
        this.scene.add(amberLight);
    }

    createTrack() {
        const trackGeo = new THREE.PlaneGeometry(16, 1500, 1, 1);
        const trackMat = new THREE.MeshStandardMaterial({
            color: 0x1a1a1a,
            roughness: 0.9,
            metalness: 0
        });
        const track = new THREE.Mesh(trackGeo, trackMat);
        track.rotation.x = -Math.PI / 2;
        track.position.z = -100;
        track.receiveShadow = true;
        this.scene.add(track);

        this.createTrackLines();
        this.createBarriers();
    }

    createTrackLines() {
        const lineGeo = new THREE.BoxGeometry(0.3, 0.05, 1500);
        const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

        const leftLine = new THREE.Mesh(lineGeo, lineMat);
        leftLine.position.set(-7, 0.03, -100);
        this.scene.add(leftLine);

        const rightLine = new THREE.Mesh(lineGeo, lineMat);
        rightLine.position.set(7, 0.03, -100);
        this.scene.add(rightLine);

        const dashGroup = new THREE.Group();
        const dashGeo = new THREE.BoxGeometry(0.2, 0.05, 2);
        const dashMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });

        for (let z = -600; z < 400; z += 8) {
            const dash = new THREE.Mesh(dashGeo, dashMat);
            dash.position.set(0, 0.03, z);
            dashGroup.add(dash);
        }
        this.scene.add(dashGroup);
    }

    createBarriers() {
        const barrierGeo = new THREE.BoxGeometry(0.8, 0.8, 1500);
        const stripedTexture = this.createStripedTexture();
        const barrierMat = new THREE.MeshStandardMaterial({
            map: stripedTexture,
            roughness: 0.8
        });

        const leftBarrier = new THREE.Mesh(barrierGeo, barrierMat);
        leftBarrier.position.set(-9, 0.4, -100);
        this.scene.add(leftBarrier);

        const rightBarrier = new THREE.Mesh(barrierGeo, barrierMat);
        rightBarrier.position.set(9, 0.4, -100);
        this.scene.add(rightBarrier);
    }

    createStripedTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');

        const stripeHeight = 8;
        for (let i = 0; i < canvas.height; i += stripeHeight * 2) {
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(0, i, canvas.width, stripeHeight);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, i + stripeHeight, canvas.width, stripeHeight);
        }

        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(1, 20);
        return texture;
    }

    createFinishLine() {
        const checkerCanvas = document.createElement('canvas');
        checkerCanvas.width = 128;
        checkerCanvas.height = 32;
        const ctx = checkerCanvas.getContext('2d');

        const size = 16;
        for (let x = 0; x < checkerCanvas.width; x += size) {
            for (let y = 0; y < checkerCanvas.height; y += size) {
                ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#ffffff' : '#000000';
                ctx.fillRect(x, y, size, size);
            }
        }

        const checkerTexture = new THREE.CanvasTexture(checkerCanvas);

        const finishGeo = new THREE.PlaneGeometry(14, 3);
        const finishMat = new THREE.MeshBasicMaterial({
            map: checkerTexture,
            side: THREE.DoubleSide
        });

        const finishLine = new THREE.Mesh(finishGeo, finishMat);
        finishLine.rotation.x = -Math.PI / 2;
        finishLine.position.set(0, 0.02, -10);
        this.scene.add(finishLine);

        // Pórtico de meta en ámbar (era rojo en el original) para que
        // combine con la identidad visual del resto del juego.
        const gantryMat = new THREE.MeshStandardMaterial({
            color: 0xd9a441,
            emissive: 0xd9a441,
            emissiveIntensity: 0.3,
            metalness: 0.7,
            roughness: 0.3
        });

        const pillarGeo = new THREE.BoxGeometry(0.5, 5, 0.5);
        const leftPillar = new THREE.Mesh(pillarGeo, gantryMat);
        leftPillar.position.set(-8, 2.5, -8);
        this.scene.add(leftPillar);

        const rightPillar = new THREE.Mesh(pillarGeo, gantryMat);
        rightPillar.position.set(8, 2.5, -8);
        this.scene.add(rightPillar);

        const topGeo = new THREE.BoxGeometry(17, 0.6, 0.6);
        const topBar = new THREE.Mesh(topGeo, gantryMat);
        topBar.position.set(0, 5, -8);
        this.scene.add(topBar);
    }

    createCars() {
        const carConfigs = [
            { color: 0xdc2626, x: -2, z: 60, speed: 1.0 },
            { color: 0x2563eb, x: 2, z: 63, speed: 0.97 },
            { color: 0x16a34a, x: -1, z: 66, speed: 0.95 },
            { color: 0xf97316, x: 1, z: 69, speed: 0.93 },
            { color: 0x06b6d4, x: 0, z: 72, speed: 0.91 }
        ];

        carConfigs.forEach((cfg, index) => {
            const car = this.createSimpleCar(cfg.color);
            car.position.set(cfg.x * 2.5, 0.2, cfg.z);
            car.userData = { speed: cfg.speed, baseZ: cfg.z, index };
            this.cars.push(car);
            this.scene.add(car);
        });
    }

    createSimpleCar(color) {
        const group = new THREE.Group();

        const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.8, roughness: 0.2 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.3, roughness: 0.8 });

        const bodyGeo = new THREE.BoxGeometry(1, 0.3, 4);
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.25;
        body.castShadow = true;
        group.add(body);

        const noseGeo = new THREE.BoxGeometry(0.4, 0.2, 1.2);
        const nose = new THREE.Mesh(noseGeo, bodyMat);
        nose.position.set(0, 0.15, -2.4);
        group.add(nose);

        const cockpitGeo = new THREE.BoxGeometry(0.6, 0.3, 1.2);
        const cockpit = new THREE.Mesh(cockpitGeo, darkMat);
        cockpit.position.set(0, 0.45, -0.3);
        group.add(cockpit);

        const fwingGeo = new THREE.BoxGeometry(2, 0.08, 0.5);
        const fwing = new THREE.Mesh(fwingGeo, bodyMat);
        fwing.position.set(0, 0.08, -2.8);
        group.add(fwing);

        const rwingGeo = new THREE.BoxGeometry(1.4, 0.5, 0.1);
        const rwing = new THREE.Mesh(rwingGeo, bodyMat);
        rwing.position.set(0, 0.7, 1.8);
        group.add(rwing);

        const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.3, 12);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });

        const wheelPositions = [[-0.65, 0, -1.5], [0.65, 0, -1.5], [-0.65, 0, 1.2], [0.65, 0, 1.2]];
        wheelPositions.forEach(pos => {
            const wheel = new THREE.Mesh(wheelGeo, wheelMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(...pos);
            wheel.userData.isWheel = true;
            group.add(wheel);
        });

        const lightGeo = new THREE.BoxGeometry(0.6, 0.1, 0.05);
        const lightMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
        const rearLight = new THREE.Mesh(lightGeo, lightMat);
        rearLight.position.set(0, 0.35, 2);
        group.add(rearLight);

        return group;
    }

    startLoading() {
        const duration = this.introDuration - 500;
        const interval = 50;
        const steps = duration / interval;
        const increment = 100 / steps;

        const loadingInterval = setInterval(() => {
            this.progress = Math.min(100, this.progress + increment + (Math.random() - 0.5));

            if (this.loadingProgress) this.loadingProgress.style.width = this.progress + '%';

            if (this.loadingText) {
                const msgIndex = Math.floor((this.progress / 100) * (this.loadingMessages.length - 1));
                this.loadingText.textContent = this.loadingMessages[Math.min(msgIndex, this.loadingMessages.length - 1)];
            }

            if (this.progress >= 100) {
                clearInterval(loadingInterval);
                if (this.loadingText) this.loadingText.textContent = '¡SEMÁFORO EN VERDE!';
            }
        }, interval);
    }

    start() {
        this.isRunning = true;
        this.startTime = performance.now();
        this.animate();
    }

    animate() {
        if (!this.isRunning) return;
        this.animationId = requestAnimationFrame(() => this.animate());

        const now = performance.now();
        const elapsed = (now - this.startTime) / 1000;

        if (now - this.lastFrameTime < this.frameInterval * 0.8) return;
        this.lastFrameTime = now;

        this.updateCars(elapsed);
        this.updateCamera(elapsed);
        this.updateFlash(elapsed);

        if (!this.isLoopMode && this.cars[0] && this.cars[0].position.z < -5 && !this.titleShown) {
            this.titleShown = true;
            this.showTitle();
        }

        this.renderer.render(this.scene, this.camera);
    }

    updateCars(elapsed) {
        const acceleration = this.isLoopMode ? 1 : Math.min(elapsed / 1.2, 1);

        this.cars.forEach((car, index) => {
            const speed = car.userData.speed * 0.7 * acceleration;
            car.position.z -= speed;
            car.position.x += Math.sin(elapsed * 2 + index) * 0.004;

            car.children.forEach(child => {
                if (child.userData.isWheel) child.rotation.x -= speed * 0.6;
            });

            if (acceleration > 0.5) {
                car.position.y = 0.2 + Math.sin(elapsed * 25 + index) * 0.008;
            }

            if (this.isLoopMode && car.position.z < -60) {
                const startPositions = [-2, 2, -1, 1, 0];
                car.position.z = car.userData.baseZ;
                car.position.x = startPositions[index] * 2.5;
            }
        });
    }

    updateCamera(elapsed) {
        const lead = this.cars[0];
        if (!lead) return;

        if (this.isLoopMode) {
            const loopTime = performance.now() / 1000;
            this.camera.position.set(
                Math.sin(loopTime * 0.25) * 12,
                2.5 + Math.sin(loopTime * 0.15) * 1.2,
                lead.position.z + 10
            );
            this.camera.lookAt(lead.position.x, 0.4, lead.position.z);
            return;
        }

        if (elapsed < 1.5) {
            const t = elapsed / 1.5;
            this.camera.position.set(-10 + t * 4, 2.5 + Math.sin(t * Math.PI) * 0.5, lead.position.z + 8);
            this.camera.lookAt(lead.position);
        } else if (elapsed < 3.0) {
            const t = (elapsed - 1.5) / 1.5;
            this.camera.position.set(Math.sin(t * 2) * 0.5, 2 + t * 0.5, lead.position.z + 6 + t * 4);
            this.camera.lookAt(lead.position.x, 0.3, lead.position.z);
        } else if (elapsed < 4.5) {
            const t = (elapsed - 3.0) / 1.5;
            this.camera.position.set(Math.sin(elapsed * 2) * 2, 0.8, lead.position.z - 8);
            this.camera.lookAt(lead.position.x, 0.5, lead.position.z);
        } else {
            const t = (elapsed - 4.5) / 2;
            this.camera.position.set(Math.sin(t * 0.5) * 4, 2 + t, -14);
            this.camera.lookAt(0, 0.5, lead.position.z);
        }
    }

    updateFlash(elapsed) {
        if (this.isLoopMode) return;
        const flashEl = document.getElementById('flash-overlay');
        if (!flashEl) return;

        let intensity = 0;
        this.flashTimes.forEach(time => {
            if (elapsed >= time - 0.02 && elapsed < time + 0.15) {
                const t = (elapsed - (time - 0.02)) / 0.17;
                intensity = Math.max(intensity, t < 0.2 ? t * 5 : (1 - t) * 1.25);
            }
        });
        flashEl.style.opacity = intensity * 0.8;
    }

    showTitle() {
        const titleOverlay = document.querySelector('.title-overlay');
        if (titleOverlay) {
            titleOverlay.style.opacity = '1';
            titleOverlay.style.transform = 'scale(1)';
        }
        setTimeout(() => this.transitionToAuth(), 2500);
    }

    transitionToAuth() {
        if (!this.introScreen || !this.authScreen) return;
        if (this.introScreen.classList.contains('fade-out')) return;

        const flashEl = document.getElementById('flash-overlay');
        if (flashEl) {
            flashEl.style.opacity = '0.9';
            setTimeout(() => flashEl.style.opacity = '0', 200);
        }

        this.introScreen.classList.add('fade-out');

        setTimeout(() => {
            this.introScreen.classList.remove('fade-out');
            this.introScreen.classList.add('bg-mode');

            const uiElements = this.introScreen.querySelectorAll(
                '.intro-overlay, .title-overlay, .loading-container, #skip-intro'
            );
            uiElements.forEach(el => { el.style.display = 'none'; });

            const startPositions = [-2, 2, -1, 1, 0];
            this.cars.forEach((car, i) => {
                car.position.z = car.userData.baseZ;
                car.position.x = startPositions[i] * 2.5;
                car.position.y = 0.2;
            });

            this.isLoopMode = true;

            this.authScreen.classList.remove('hidden');
            this.authScreen.classList.add('visible');
            this.authScreen.style.opacity = '0';

            requestAnimationFrame(() => {
                this.authScreen.style.transition = 'opacity 0.8s ease';
                this.authScreen.style.opacity = '1';
            });
        }, 1000);
    }

    cleanup() {
        this.isRunning = false;
        if (this.animationId) cancelAnimationFrame(this.animationId);
        window.removeEventListener('resize', this.onResize);

        if (this.renderer) this.renderer.dispose();
        if (this.scene) {
            this.scene.traverse(obj => {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) {
                    if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
                    else obj.material.dispose();
                }
            });
        }
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.cars = [];
    }

    onResize = () => {
        if (!this.camera || !this.renderer) return;
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        const pixelRatio = Math.min(window.devicePixelRatio, 1.5);
        this.renderer.setPixelRatio(pixelRatio);
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    bindEvents() {
        window.addEventListener('resize', this.onResize);

        const skipBtn = document.getElementById('skip-intro');
        if (skipBtn) {
            skipBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.transitionToAuth();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
                e.preventDefault();
                if (this.progress > 70 || this.isLoopMode) this.transitionToAuth();
            }
        });
    }

    fallbackToCSSIntro() {
        console.log('Usando fallback CSS de la intro');
        if (this.introScreen) this.introScreen.style.display = 'none';
        if (this.authScreen) {
            this.authScreen.classList.remove('hidden');
            this.authScreen.classList.add('visible');
            this.authScreen.style.opacity = '1';
        }
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    // Si ya hay sesión válida, directo al menú — sin repetir la intro.
    const token = localStorage.getItem('msmanager_token');
    if (token) {
        try {
            const res = await fetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + token } });
            if (res.ok) {
                window.location.href = '/index.html';
                return;
            }
        } catch (e) { /* sigue con la intro */ }
        localStorage.removeItem('msmanager_token');
    }

    playOpeningMusic();

    const intro = new CinematicIntro3D();
    intro.init();
});

function playOpeningMusic() {
    const music = document.getElementById('opening-music');
    if (!music) return;

    music.volume = 0.45;
    const playPromise = music.play();

    if (playPromise !== undefined) {
        playPromise.catch(() => {
            // Autoplay con sonido bloqueado por el navegador — se arranca
            // en cuanto haya la primera interacción del jugador.
            const resume = () => {
                music.play().catch(() => {});
                document.removeEventListener('click', resume);
                document.removeEventListener('keydown', resume);
            };
            document.addEventListener('click', resume);
            document.addEventListener('keydown', resume);
        });
    }
}