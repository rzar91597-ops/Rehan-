export function mergeFloat32Chunks(chunks: Float32Array[]): Float32Array {
  let totalLength = 0;
  for (const chunk of chunks) {
    totalLength += chunk.length;
  }
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function float32ChunksToInt16Base64(chunks: Float32Array[]): string {
  const merged = mergeFloat32Chunks(chunks);
  const int16 = new Int16Array(merged.length);
  for (let i = 0; i < merged.length; i++) {
    const s = Math.max(-1, Math.min(1, merged[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return uint8ArrayToBase64(new Uint8Array(int16.buffer));
}

export function encodePcm16ToWavBase64(
  chunks: Float32Array[],
  sampleRate = 16000
): string {
  const merged = mergeFloat32Chunks(chunks);
  const dataLength = merged.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataLength, true);

  let byteOffset = 44;
  for (let i = 0; i < merged.length; i++) {
    const s = Math.max(-1, Math.min(1, merged[i]));
    view.setInt16(byteOffset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    byteOffset += 2;
  }

  return uint8ArrayToBase64(new Uint8Array(buffer));
}

export function resampleFloat32(
  samples: Float32Array,
  fromSampleRate: number,
  toSampleRate = 16000
): Float32Array {
  if (
    !fromSampleRate ||
    fromSampleRate <= 0 ||
    Math.abs(fromSampleRate - toSampleRate) < 50 ||
    samples.length === 0
  ) {
    return samples;
  }
  const ratio = fromSampleRate / toSampleRate;
  const newLength = Math.max(1, Math.round(samples.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const srcIndex = i * ratio;
    const low = Math.floor(srcIndex);
    const high = Math.min(samples.length - 1, low + 1);
    const frac = srcIndex - low;
    result[i] = samples[low] * (1 - frac) + samples[high] * frac;
  }
  return result;
}

export function hasAudibleSpeech(
  samples: Float32Array,
  sampleRate = 16000
): boolean {
  const minSamples = Math.max(4000, Math.round(sampleRate * 0.35));
  if (samples.length < minSamples) return false;
  let voicedSamples = 0;
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    const abs = Math.abs(v);
    sumSq += v * v;
    if (abs > peak) peak = abs;
    if (abs > 0.02) {
      voicedSamples++;
    }
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return rms > 0.008 && peak > 0.04 && voicedSamples > Math.round(sampleRate * 0.03);
}

export function normalizePcmForVerification(
  samples: Float32Array
): Float32Array {
  if (samples.length === 0) return samples;
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    const abs = Math.abs(v);
    sumSq += v * v;
    if (abs > peak) peak = abs;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  if (rms < 0.004 || peak < 0.01) return samples;

  const targetRms = 0.11;
  const maxPeakCeiling = 0.92;
  const desiredGain = rms < targetRms ? targetRms / rms : 1.0;
  const safeMaxGain = peak > 0 ? maxPeakCeiling / peak : 1.0;
  const gain = Math.min(5.5, desiredGain, safeMaxGain);
  if (gain <= 1.08) return samples;

  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] * gain;
    out[i] = v > 0.98 ? 0.98 : v < -0.98 ? -0.98 : v;
  }
  return out;
}

export function estimateMeanPitchHz(
  samples: Float32Array,
  sampleRate = 16000
): number | undefined {
  const frameSize = 1024;
  const hopSize = 512;
  const minLag = Math.floor(sampleRate / 340); // ~340 Hz max
  const maxLag = Math.floor(sampleRate / 65); // ~65 Hz min
  const pitches: number[] = [];

  for (let start = 0; start + frameSize <= samples.length; start += hopSize) {
    let energy = 0;
    for (let i = 0; i < frameSize; i++) {
      const s = samples[start + i];
      energy += s * s;
    }
    const rms = Math.sqrt(energy / frameSize);
    if (rms < 0.01) continue;

    let bestLag = -1;
    let bestCorr = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let corr = 0;
      let normA = 0;
      let normB = 0;
      for (let i = 0; i < frameSize - lag; i++) {
        const a = samples[start + i];
        const b = samples[start + i + lag];
        corr += a * b;
        normA += a * a;
        normB += b * b;
      }
      const denom = Math.sqrt(normA * normB);
      const normalized = denom > 0 ? corr / denom : 0;
      if (normalized > bestCorr) {
        bestCorr = normalized;
        bestLag = lag;
      }
    }

    if (bestLag > 0 && bestCorr > 0.56) {
      pitches.push(sampleRate / bestLag);
    }
  }

  if (pitches.length < 3) return undefined;
  pitches.sort((a, b) => a - b);
  const rawMedian = pitches[Math.floor(pitches.length / 2)];
  // Filter out octave-jump outliers (>1.65x or <0.6x from median)
  const core = pitches.filter(
    (p) => p >= rawMedian * 0.6 && p <= rawMedian * 1.65
  );
  const pool = core.length >= 3 ? core : pitches;
  const median = pool[Math.floor(pool.length / 2)];
  return Math.round(median);
}

export function computePitchRangeHz(
  pitches: Array<number | undefined>
): [number, number] | undefined {
  const valid = pitches.filter(
    (p): p is number => typeof p === 'number' && Number.isFinite(p) && p > 0
  );
  if (valid.length === 0) return undefined;
  return [Math.min(...valid), Math.max(...valid)];
}

export async function captureWavVoiceSample(options?: {
  durationMs?: number;
  onLevel?: (rms: number) => void;
  onProgress?: (elapsedMs: number) => void;
  signal?: AbortSignal;
}): Promise<{
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  pitchHz?: number;
}> {
  const durationMs = options?.durationMs ?? 4500;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Microphone audio engine is not supported in this browser.');
  }
  let ctx: AudioContext;
  try {
    ctx = new AudioCtx({ sampleRate: 16000 });
  } catch {
    ctx = new AudioCtx();
  }
  await ctx.resume();
  const actualSampleRate = ctx.sampleRate || 16000;

  return new Promise((resolve, reject) => {
    const chunks: Float32Array[] = [];
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const startTime = Date.now();
    let settled = false;

    const cleanup = () => {
      try {
        processor.disconnect();
        processor.onaudioprocess = null;
        source.disconnect();
      } catch {
        // Ignore disconnect error
      }
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    };

    const finish = (cancelled = false) => {
      if (settled) return;
      settled = true;
      cleanup();

      if (cancelled) {
        reject(new Error('Voice recording cancelled.'));
        return;
      }

      const merged = mergeFloat32Chunks(chunks);
      const resampled = resampleFloat32(merged, actualSampleRate, 16000);
      if (!hasAudibleSpeech(resampled, 16000)) {
        reject(
          new Error(
            'No clear voice detected. Please speak clearly near your microphone.'
          )
        );
        return;
      }

      const normalized = normalizePcmForVerification(resampled);
      const audioBase64 = encodePcm16ToWavBase64([normalized], 16000);
      const pitchHz = estimateMeanPitchHz(normalized, 16000);
      const actualSec = Math.max(
        1,
        Math.round((normalized.length / 16000) * 10) / 10
      );

      resolve({
        audioBase64,
        mimeType: 'audio/wav',
        durationSec: actualSec,
        pitchHz,
      });
    };

    const abortHandler = () => finish(true);
    if (options?.signal) {
      if (options.signal.aborted) {
        finish(true);
        return;
      }
      options.signal.addEventListener('abort', abortHandler, { once: true });
    }

    processor.onaudioprocess = (e) => {
      if (settled) return;
      const input = e.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(input));

      let sumSq = 0;
      for (let i = 0; i < input.length; i++) {
        sumSq += input[i] * input[i];
      }
      const rms = Math.sqrt(sumSq / input.length);
      options?.onLevel?.(Math.min(1, rms * 6));

      const elapsed = Date.now() - startTime;
      options?.onProgress?.(Math.min(durationMs, elapsed));

      if (elapsed >= durationMs) {
        if (options?.signal) {
          options.signal.removeEventListener('abort', abortHandler);
        }
        finish(false);
      }
    };

    source.connect(processor);
    processor.connect(ctx.destination);
  });
}

/**
 * Captures a single spoken utterance in the browser with VAD speech-onset + trailing-silence auto-stop
 * and encodes it as 16kHz mono WAV base64 for strict Owner Voice Lock verification.
 */
export function captureVadWavTurn(options?: {
  maxDurationMs?: number;
  silenceStopMs?: number;
  onLevel?: (rms: number) => void;
  onAudio: (result: {
    audioBase64: string;
    mimeType: string;
    durationSec: number;
    pitchHz?: number;
  }) => void;
  onError: (msg: string) => void;
}): () => void {
  const maxDurationMs = options?.maxDurationMs ?? 6500;
  const silenceStopMs = options?.silenceStopMs ?? 1100;
  let cancelled = false;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let processor: ScriptProcessorNode | null = null;
  let source: MediaStreamAudioSourceNode | null = null;

  const cleanup = () => {
    try {
      if (processor) {
        processor.onaudioprocess = null;
        processor.disconnect();
      }
      source?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    processor = null;
    source = null;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  };

  void (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (cancelled) {
        cleanup();
        return;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        cleanup();
        options?.onError('Audio engine supported nahi hai is browser me.');
        return;
      }

      try {
        ctx = new AudioCtx({ sampleRate: 16000 });
      } catch {
        ctx = new AudioCtx();
      }
      await ctx.resume();
      if (cancelled) {
        cleanup();
        return;
      }

      const actualSampleRate = ctx.sampleRate || 16000;
      source = ctx.createMediaStreamSource(stream);
      processor = ctx.createScriptProcessor(4096, 1, 1);

      const startedAt = Date.now();
      let speechStarted = false;
      let speechStartAt = 0;
      let lastLoudAt = 0;
      let preRoll: Float32Array | null = null;
      const speechChunks: Float32Array[] = [];
      let finished = false;

      const finishTurn = () => {
        if (finished || cancelled) return;
        finished = true;
        cleanup();

        const merged = mergeFloat32Chunks(speechChunks);
        const resampled = resampleFloat32(merged, actualSampleRate, 16000);
        if (!speechStarted || !hasAudibleSpeech(resampled, 16000)) {
          options?.onError('Koi saaf awaaz sunai nahi di — fir se bolein.');
          return;
        }
        const normalized = normalizePcmForVerification(resampled);
        const audioBase64 = encodePcm16ToWavBase64([normalized], 16000);
        const pitchHz = estimateMeanPitchHz(normalized, 16000);
        const durationSec = Math.max(
          0.5,
          Math.round((normalized.length / 16000) * 10) / 10
        );
        options?.onAudio({
          audioBase64,
          mimeType: 'audio/wav',
          durationSec,
          pitchHz,
        });
      };

      processor.onaudioprocess = (e) => {
        if (cancelled || finished) return;
        const input = e.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input);

        let sumSq = 0;
        for (let i = 0; i < copy.length; i++) {
          sumSq += copy[i] * copy[i];
        }
        const rms = copy.length > 0 ? Math.sqrt(sumSq / copy.length) : 0;
        options?.onLevel?.(Math.min(1, rms * 6));

        const now = Date.now();
        if (!speechStarted) {
          if (rms >= 0.015) {
            speechStarted = true;
            speechStartAt = now;
            lastLoudAt = now;
            if (preRoll) speechChunks.push(preRoll);
            speechChunks.push(copy);
            preRoll = null;
          } else {
            preRoll = copy;
            if (now - startedAt >= Math.min(4500, maxDurationMs)) {
              finishTurn();
            }
          }
        } else {
          speechChunks.push(copy);
          if (rms >= 0.011) {
            lastLoudAt = now;
          }
          if (now - speechStartAt >= 550 && now - lastLoudAt >= silenceStopMs) {
            finishTurn();
          } else if (now - startedAt >= maxDurationMs) {
            finishTurn();
          }
        }
      };

      source.connect(processor);
      processor.connect(ctx.destination);
    } catch {
      if (!cancelled) {
        cleanup();
        options?.onError('Microphone access allow karein.');
      }
    }
  })();

  return () => {
    cancelled = true;
    cleanup();
  };
}

function decodeWavBase64ToFloat32(
  base64: string
): { samples: Float32Array; sampleRate: number } | null {
  try {
    const clean = base64.replace(/^data:[^;]+;base64,/, '').trim();
    if (!clean) return null;
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    if (bytes.length < 44) return null;
    const view = new DataView(bytes.buffer);
    const riff =
      String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'RIFF';
    if (!riff) return null;

    let sampleRate = 16000;
    let numChannels = 1;
    let bitsPerSample = 16;
    let dataOffset = 44;
    let dataLength = bytes.length - 44;

    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const id = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
      const size = view.getUint32(offset + 4, true);
      if (id === 'fmt ' && offset + 24 <= bytes.length) {
        numChannels = view.getUint16(offset + 10, true) || 1;
        sampleRate = view.getUint32(offset + 12, true) || 16000;
        bitsPerSample = view.getUint16(offset + 22, true) || 16;
      } else if (id === 'data') {
        dataOffset = offset + 8;
        dataLength = Math.min(size, bytes.length - dataOffset);
        break;
      }
      offset += 8 + size + (size % 2);
    }

    if (bitsPerSample !== 16 || dataLength <= 0) return null;
    const frameBytes = 2 * numChannels;
    const totalFrames = Math.floor(dataLength / frameBytes);
    const mono = new Float32Array(totalFrames);
    for (let i = 0; i < totalFrames; i++) {
      let sum = 0;
      for (let ch = 0; ch < numChannels; ch++) {
        sum += view.getInt16(dataOffset + i * frameBytes + ch * 2, true) / 32768;
      }
      mono[i] = sum / numChannels;
    }
    const resampled = resampleFloat32(mono, sampleRate, 16000);
    return { samples: normalizePcmForVerification(resampled), sampleRate: 16000 };
  } catch {
    return null;
  }
}

const SPECTRAL_BANDS_HZ = [
  140, 210, 300, 430, 600, 840, 1150, 1550, 2050, 2650, 3300, 4000,
];

function extractSpectralTimbreVector(
  samples: Float32Array,
  sampleRate = 16000
): number[] | null {
  const frameSize = 256;
  const hop = 128;
  const dims = SPECTRAL_BANDS_HZ.length;
  const accum = new Float64Array(dims);
  let activeFrames = 0;

  // Precompute cosine/sine coefficients per band (Goertzel-style single-bin energy)
  const coeffs = SPECTRAL_BANDS_HZ.map((hz) => 2 * Math.cos((2 * Math.PI * hz) / sampleRate));

  for (let start = 0; start + frameSize <= samples.length; start += hop) {
    let sumSq = 0;
    for (let i = 0; i < frameSize; i++) {
      const s = samples[start + i];
      sumSq += s * s;
    }
    if (Math.sqrt(sumSq / frameSize) < 0.014) continue;

    const bandLog = new Float64Array(dims);
    let bandNorm = 0;
    for (let b = 0; b < dims; b++) {
      const c = coeffs[b];
      let q1 = 0;
      let q2 = 0;
      for (let i = 0; i < frameSize; i++) {
        // Hann window reduces spectral leakage
        const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (frameSize - 1)));
        const q0 = c * q1 - q2 + samples[start + i] * w;
        q2 = q1;
        q1 = q0;
      }
      const power = Math.max(1e-9, q1 * q1 + q2 * q2 - q1 * q2 * c);
      const logE = Math.log10(1 + power);
      bandLog[b] = logE;
      bandNorm += logE * logE;
    }
    const inv = bandNorm > 0 ? 1 / Math.sqrt(bandNorm) : 0;
    if (inv > 0) {
      for (let b = 0; b < dims; b++) {
        accum[b] += bandLog[b] * inv;
      }
      activeFrames++;
    }
  }

  if (activeFrames < 3) return null;
  const out = Array.from(accum, (v) => v / activeFrames);
  let norm = 0;
  for (const v of out) norm += v * v;
  const mag = Math.sqrt(norm) || 1;
  return out.map((v) => v / mag);
}

function cosineSim(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
  }
  return dot;
}

export function verifyVoiceOfflineLocal(params: {
  sampleBase64: string;
  samplePitchHz?: number;
  ownerAudioBase64: string;
  ownerPitchHz?: number;
  ownerPitchRangeHz?: [number, number];
  ownerExtraSamples?: Array<{ audioBase64: string; pitchHz?: number }>;
}): {
  speechDetected: boolean;
  isOwner: boolean;
  confidence: 'high' | 'medium' | 'low';
  detectedPitchHz?: number;
  reason: string;
} {
  const probe = decodeWavBase64ToFloat32(params.sampleBase64);
  if (!probe || !hasAudibleSpeech(probe.samples, 16000)) {
    return {
      speechDetected: false,
      isOwner: false,
      confidence: 'low',
      reason: 'Koi saaf awaaz sunai nahi di — fir se bolein.',
    };
  }

  const probePitch =
    params.samplePitchHz ?? estimateMeanPitchHz(probe.samples, 16000);
  const probeVec = extractSpectralTimbreVector(probe.samples, 16000);

  const ownerAudios = [
    params.ownerAudioBase64,
    ...(params.ownerExtraSamples?.map((s) => s.audioBase64) || []),
  ].filter(Boolean);

  let bestSim = 0;
  let hasOwnerVec = false;
  if (probeVec) {
    for (const rawOwner of ownerAudios.slice(0, 3)) {
      const ref = decodeWavBase64ToFloat32(rawOwner);
      if (!ref) continue;
      const refVec = extractSpectralTimbreVector(ref.samples, 16000);
      if (!refVec) continue;
      hasOwnerVec = true;
      const sim = cosineSim(probeVec, refVec);
      if (sim > bestSim) bestSim = sim;
    }
  }

  let pitchCompatible = true;
  let pitchVeryClose = false;
  if (
    typeof probePitch === 'number' &&
    typeof params.ownerPitchHz === 'number' &&
    params.ownerPitchHz > 0
  ) {
    const [minP, maxP] = params.ownerPitchRangeHz || [
      params.ownerPitchHz,
      params.ownerPitchHz,
    ];
    const lowBound = Math.min(minP, params.ownerPitchHz) - 34;
    const highBound = Math.max(maxP, params.ownerPitchHz) + 34;
    pitchCompatible = probePitch >= lowBound && probePitch <= highBound;
    pitchVeryClose = Math.abs(probePitch - params.ownerPitchHz) <= 26;
  }

  if (!pitchCompatible) {
    return {
      speechDetected: true,
      isOwner: false,
      confidence: 'low',
      detectedPitchHz: probePitch,
      reason: 'Offline check: Awaaz ki pitch owner se match nahi hui.',
    };
  }

  if (hasOwnerVec) {
    const matched = bestSim >= 0.87 || (bestSim >= 0.82 && pitchVeryClose);
    return {
      speechDetected: true,
      isOwner: matched,
      confidence: bestSim >= 0.93 ? 'high' : matched ? 'medium' : 'low',
      detectedPitchHz: probePitch,
      reason: matched
        ? 'Offline voice match verified.'
        : 'Offline check: Awaaz owner se match nahi hui.',
    };
  }

  // Fallback if owner sample wasn't WAV
  if (pitchVeryClose) {
    return {
      speechDetected: true,
      isOwner: true,
      confidence: 'medium',
      detectedPitchHz: probePitch,
      reason: 'Offline pitch check verified.',
    };
  }

  return {
    speechDetected: true,
    isOwner: false,
    confidence: 'low',
    detectedPitchHz: probePitch,
    reason: 'Offline voice match nahi hua — PIN se unlock karein.',
  };
}


