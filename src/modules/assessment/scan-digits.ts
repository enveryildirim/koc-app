/** Tarayıcıda çalışan ONNX Model Zoo MNIST-8 ağının katmanları. */
export function digitRecognizer(weights: Float32Array) {
  if (weights.length !== 5994) throw new Error("Rakam modeli yüklenemedi.");
  const conv1 = weights.subarray(0, 200);
  const bias1 = weights.subarray(200, 208);
  const conv2 = weights.subarray(208, 3408);
  const bias2 = weights.subarray(3408, 3424);
  const linear = weights.subarray(3424, 5984);
  const bias = weights.subarray(5984);

  return (pixels: Float32Array) => {
    const first = convolution(pixels, 28, 1, conv1, bias1);
    const second = convolution(pool(first, 28, 8, 2), 14, 8, conv2, bias2);
    const features = pool(second, 14, 16, 3);
    const output = Float32Array.from(bias);
    for (let i = 0; i < features.length; i++) {
      for (let d = 0; d < 10; d++) output[d] += features[i] * linear[i * 10 + d];
    }
    const peak = Math.max(...output);
    const digit = output.indexOf(peak);
    const confidence = 1 / output.reduce((total, value) => total + Math.exp(value - peak), 0);
    return { digit, confidence };
  };
}

function convolution(input: Float32Array, size: number, channels: number, weights: Float32Array, bias: Float32Array) {
  const plane = size * size;
  const out = new Float32Array(plane * bias.length);
  for (let filter = 0; filter < bias.length; filter++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let value = bias[filter];
        for (let c = 0; c < channels; c++) {
          const kernel = (filter * channels + c) * 25;
          for (let ky = Math.max(0, 2 - y); ky < Math.min(5, size + 2 - y); ky++) {
            const start = c * plane + (y + ky - 2) * size + x - 2;
            for (let kx = Math.max(0, 2 - x); kx < Math.min(5, size + 2 - x); kx++) {
              value += input[start + kx] * weights[kernel + ky * 5 + kx];
            }
          }
        }
        out[filter * plane + y * size + x] = Math.max(0, value);
      }
    }
  }
  return out;
}

function pool(input: Float32Array, size: number, channels: number, step: number) {
  const n = Math.floor(size / step);
  const out = new Float32Array(n * n * channels);
  for (let c = 0; c < channels; c++) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let value = 0;
        for (let dy = 0; dy < step; dy++) for (let dx = 0; dx < step; dx++) {
          value = Math.max(value, input[c * size * size + (y * step + dy) * size + x * step + dx]);
        }
        out[c * n * n + y * n + x] = value;
      }
    }
  }
  return out;
}

export type RecognizeDigit = ReturnType<typeof digitRecognizer>;
let model: Promise<RecognizeDigit> | undefined;
export function loadDigitRecognizer() {
  model ??= fetch("/models/assessment-mnist.f32").then(async (response) => {
    if (!response.ok) throw new Error("Rakam modeli yüklenemedi.");
    return digitRecognizer(new Float32Array(await response.arrayBuffer()));
  }).catch((error) => {
    model = undefined;
    throw error;
  });
  return model;
}
