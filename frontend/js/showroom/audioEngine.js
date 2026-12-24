/**
 * LAVISH — Synthesized Architectural Elevator Acoustic Engine
 * Disabled by default; unlocks strictly after explicit user opt-in.
 */
export class LavishAudioEngine {
    constructor() {
        this.enabled = false;
        this.volume = 0.45;
        this.ambientMusic = false;
        this.ctx = null;
        this.masterGain = null;
        this.motorOsc = null;
        this.motorGain = null;
        this.ambientGain = null;
        this.ambientNodes = [];
    }

    ensureContext() {
        if (this.ctx) return true;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? this.volume : 0;
        this.masterGain.connect(this.ctx.destination);

        // Continuous subtle traction motor oscillator (muted unless moving)
        this.motorOsc = this.ctx.createOscillator();
        this.motorOsc.type = "triangle";
        this.motorOsc.frequency.value = 54;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 180;
        this.motorGain = this.ctx.createGain();
        this.motorGain.gain.value = 0;
        this.motorOsc.connect(filter);
        filter.connect(this.motorGain);
        this.motorGain.connect(this.masterGain);
        this.motorOsc.start();
        return true;
    }

    setEnabled(flag) {
        this.enabled = Boolean(flag);
        if (this.enabled && this.ensureContext()) {
            if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
            this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
            this.syncAmbient();
        } else if (this.ctx && this.masterGain) {
            this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
            this.setMotorSpeed(0);
            this.stopAmbient();
        }
        return this.enabled;
    }

    setVolume(val) {
        this.volume = Math.max(0, Math.min(1, Number(val)));
        if (this.ctx && this.masterGain && this.enabled) {
            this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.06);
        }
    }

    setAmbientMusic(flag) {
        this.ambientMusic = Boolean(flag);
        if (this.enabled) this.syncAmbient();
    }

    syncAmbient() {
        if (!this.enabled || !this.ambientMusic) {
            this.stopAmbient();
            return;
        }
        if (!this.ensureContext() || this.ambientNodes.length) return;
        const now = this.ctx.currentTime;
        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.setValueAtTime(0.0001, now);
        this.ambientGain.gain.linearRampToValueAtTime(0.045, now + 1.2);
        const lp = this.ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 420;
        this.ambientGain.connect(lp);
        lp.connect(this.masterGain);

        [146.83, 220.0, 293.66].forEach((freq) => {
            const osc = this.ctx.createOscillator();
            osc.type = "sine";
            osc.frequency.value = freq;
            osc.connect(this.ambientGain);
            osc.start();
            this.ambientNodes.push(osc);
        });
    }

    stopAmbient() {
        if (!this.ctx || !this.ambientNodes.length) return;
        const nodes = this.ambientNodes.splice(0);
        const g = this.ambientGain;
        this.ambientGain = null;
        if (g) g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
        setTimeout(() => {
            nodes.forEach((n) => { try { n.stop(); n.disconnect(); } catch {} });
            if (g) try { g.disconnect(); } catch {}
        }, 400);
    }

    playButtonClick() {
        if (!this.enabled || !this.ensureContext()) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.045);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.055);
    }

    playArrivalChime(direction = 1) {
        if (!this.enabled || !this.ensureContext()) return;
        const now = this.ctx.currentTime;
        const tones = direction >= 0 ? [739.99, 1108.73] : [987.77, 659.25];
        tones.forEach((freq, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, now + idx * 0.14);
            gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
            gain.gain.linearRampToValueAtTime(0.16, now + idx * 0.14 + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.85);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now + idx * 0.14);
            osc.stop(now + idx * 0.14 + 0.9);
        });
    }

    playDoorGlide(opening = true) {
        if (!this.enabled || !this.ensureContext()) return;
        const now = this.ctx.currentTime;
        const bufferSize = Math.floor(this.ctx.sampleRate * 0.42);
        const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(opening ? 320 : 240, now);
        filter.frequency.linearRampToValueAtTime(opening ? 190 : 140, now + 0.4);
        filter.Q.value = 3.2;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        src.start(now);
    }

    setMotorSpeed(normSpeed) {
        if (!this.ctx || !this.motorGain || !this.motorOsc) return;
        const v = this.enabled ? Math.max(0, Math.min(1, normSpeed)) : 0;
        const now = this.ctx.currentTime;
        this.motorOsc.frequency.setTargetAtTime(52 + v * 58, now, 0.08);
        this.motorGain.gain.setTargetAtTime(v * 0.09, now, 0.08);
    }

    announceFloor(label) {
        if (!this.enabled) return;
        if ("speechSynthesis" in window) {
            try {
                window.speechSynthesis.cancel();
                const u = new SpeechSynthesisUtterance(label);
                u.rate = 0.95;
                u.pitch = 0.92;
                u.volume = Math.min(1, this.volume);
                window.speechSynthesis.speak(u);
            } catch {}
        }
    }
}
