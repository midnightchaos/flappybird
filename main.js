import { Hands, HAND_CONNECTIONS } from '@mediapipe/hands';
import { Camera } from '@mediapipe/camera_utils';
import { drawConnectors, drawLandmarks } from '@mediapipe/drawing_utils';

// Constants
const GRAVITY = 15; // Adjusted for delta-time
const FLAP_STRENGTH = -400; // Adjusted for delta-time
const PIPE_SPEED = 200; // Adjusted for delta-time (pixels per second)
const PIPE_SPAWN_RATE = 2500; // ms
const PIPE_GAP = 280;

class Bird {
    constructor(canvasWidth, canvasHeight) {
        this.x = canvasWidth * 0.2;
        this.y = canvasHeight / 2;
        this.velocity = 0;
        this.radius = 20;
        this.rotation = 0;
    }

    update(dt) {
        this.velocity += GRAVITY;
        this.y += this.velocity * dt;

        // Rotation mapping
        this.rotation = Math.min(Math.PI / 4, Math.max(-Math.PI / 4, (this.velocity / 600) * (Math.PI / 4)));
    }

    flap() {
        this.velocity = FLAP_STRENGTH;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);

        // Body
        ctx.fillStyle = '#ffcf33';
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Eye
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(10, -5, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(13, -5, 3, 0, Math.PI * 2);
        ctx.fill();

        // Beak
        ctx.fillStyle = '#ff6b6b';
        ctx.beginPath();
        ctx.moveTo(15, 5);
        ctx.lineTo(30, 8);
        ctx.lineTo(15, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
    }
}

class Pipe {
    constructor(canvasWidth, canvasHeight) {
        this.x = canvasWidth;
        this.width = 80;
        this.gapTop = Math.random() * (canvasHeight - PIPE_GAP - 200) + 100;
        this.height = canvasHeight;
        this.passed = false;
    }

    update(dt) {
        this.x -= PIPE_SPEED * dt;
    }

    draw(ctx) {
        ctx.fillStyle = '#2ecc71';
        ctx.strokeStyle = '#27ae60';
        ctx.lineWidth = 4;

        // Top pipe
        ctx.fillRect(this.x, 0, this.width, this.gapTop);
        ctx.strokeRect(this.x, 0, this.width, this.gapTop);

        // Bottom pipe
        const bottomY = this.gapTop + PIPE_GAP;
        ctx.fillRect(this.x, bottomY, this.width, this.height - bottomY);
        ctx.strokeRect(this.x, bottomY, this.width, this.height - bottomY);
    }
}

class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.resize();

        this.bird = new Bird(this.canvas.width, this.canvas.height);
        this.pipes = [];
        this.score = 0;
        this.gameState = 'MENU'; // MENU, PLAYING, GAMEOVER
        this.lastPipeTime = 0;
        this.lastFrameTime = 0;

        // UI Elements
        this.menu = document.getElementById('menu');
        this.gameOverlay = document.getElementById('game-overlay');
        this.gameOverScreen = document.getElementById('game-over');
        this.scoreValue = document.getElementById('score-value');
        this.finalScoreValue = document.getElementById('final-score-value');
        this.loadingScreen = document.getElementById('loading-screen');

        window.addEventListener('resize', () => this.resize());
        document.getElementById('start-btn').onclick = () => this.start();
        document.getElementById('restart-btn').onclick = () => this.start();

        // Mouse/Touch Fallback
        this.canvas.addEventListener('mousedown', () => this.handleInput());
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.handleInput();
        });

        // Keyboard Fallback
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Space' || e.code === 'ArrowUp') {
                this.handleInput();
            }
        });

        this.initHands();
        this.animate();
    }

    handleInput() {
        if (this.gameState === 'PLAYING') {
            this.bird.flap();
        } else if (this.gameState === 'MENU' || this.gameState === 'GAMEOVER') {
            this.start();
        }
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    initHands() {
        const videoElement = document.getElementById('input-video');
        const canvasElement = document.getElementById('output-canvas');
        const canvasCtx = canvasElement.getContext('2d');
        const statusElement = document.getElementById('camera-status');

        const hands = new Hands({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });

        hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 0, // Faster tracking
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        let lastHandY = 0;
        const GESTURE_THRESHOLD = 0.02; // Much more sensitive (0.05 was too strict)
        const DEBOUNCE_TIME = 200; // ms
        let lastFlapTime = 0;

        hands.onResults((results) => {
            canvasCtx.save();
            canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

            if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
                const landmarks = results.multiHandLandmarks[0];

                // Draw skeleton in preview
                drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, { color: '#00FF00', lineWidth: 5 });
                drawLandmarks(canvasCtx, landmarks, { color: '#FF0000', lineWidth: 2 });

                // Gesture Logic
                const currentY = landmarks[0].y;
                const now = Date.now();

                // Track upward movement
                if (lastHandY - currentY > GESTURE_THRESHOLD) {
                    if (now - lastFlapTime > DEBOUNCE_TIME) {
                        this.handleInput();
                        lastFlapTime = now;

                        // Visual feedback pulse in camera preview
                        statusElement.innerText = "✨ FLAPPING! ✨";
                        statusElement.style.background = "rgba(0, 255, 0, 0.4)";
                        setTimeout(() => {
                            statusElement.style.background = "rgba(0, 0, 0, 0.7)";
                        }, 200);
                    }
                }
                lastHandY = currentY;
                statusElement.innerText = "Hand Detected";
                statusElement.style.color = "#00FF00";
            } else {
                statusElement.innerText = "No Hand Detected";
                statusElement.style.color = "#FF4757";
            }
            canvasCtx.restore();
        });

        const camera = new Camera(videoElement, {
            onFrame: async () => {
                await hands.send({ image: videoElement });
            },
            width: 640,
            height: 480
        });

        camera.start().then(() => {
            this.loadingScreen.classList.add('hidden');
        });
    }

    start() {
        this.bird = new Bird(this.canvas.width, this.canvas.height);
        this.pipes = [];
        this.score = 0;
        this.scoreValue.innerText = '0';
        this.gameState = 'PLAYING';
        this.lastFrameTime = performance.now();
        this.lastPipeTime = performance.now();
        this.menu.classList.add('hidden');
        this.gameOverScreen.classList.add('hidden');
        this.gameOverlay.classList.remove('hidden');
    }

    gameOver() {
        this.gameState = 'GAMEOVER';
        this.finalScoreValue.innerText = this.score;
        this.gameOverScreen.classList.remove('hidden');
        this.gameOverlay.classList.add('hidden');
    }

    update(timestamp) {
        if (this.gameState !== 'PLAYING') return;

        if (!this.lastFrameTime) this.lastFrameTime = timestamp;
        const dt = (timestamp - this.lastFrameTime) / 1000;
        this.lastFrameTime = timestamp;

        if (dt > 0.1) return; // Prevent huge jumps during lag

        this.bird.update(dt);

        // Check bounds
        if (this.bird.y + this.bird.radius > this.canvas.height || this.bird.y - this.bird.radius < 0) {
            this.gameOver();
        }

        // Handle pipes
        if (timestamp - this.lastPipeTime > PIPE_SPAWN_RATE) {
            this.pipes.push(new Pipe(this.canvas.width, this.canvas.height));
            this.lastPipeTime = timestamp;
        }

        for (let i = this.pipes.length - 1; i >= 0; i--) {
            const pipe = this.pipes[i];
            pipe.update(dt);

            // Collision
            const birdBBox = {
                left: this.bird.x - this.bird.radius + 5,
                right: this.bird.x + this.bird.radius - 5,
                top: this.bird.y - this.bird.radius + 5,
                bottom: this.bird.y + this.bird.radius - 5
            };

            const pipeX = pipe.x;
            const pipeWidth = pipe.width;

            if (birdBBox.right > pipeX && birdBBox.left < pipeX + pipeWidth) {
                if (birdBBox.top < pipe.gapTop || birdBBox.bottom > pipe.gapTop + PIPE_GAP) {
                    this.gameOver();
                }
            }

            // Score
            if (!pipe.passed && pipe.x + pipe.width < this.bird.x) {
                pipe.passed = true;
                this.score++;
                this.scoreValue.innerText = this.score;
            }

            // Remove offscreen
            if (pipe.x + pipe.width < 0) {
                this.pipes.splice(i, 1);
            }
        }
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Draw background elements (clouds/stars could go here)

        this.pipes.forEach(pipe => pipe.draw(this.ctx));
        this.bird.draw(this.ctx);
    }

    animate(timestamp = 0) {
        this.update(timestamp);
        this.draw();
        requestAnimationFrame((t) => this.animate(t));
    }
}

new Game();
