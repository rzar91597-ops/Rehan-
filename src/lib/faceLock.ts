export async function captureFrontCameraSnapshot(): Promise<{
  imageBase64: string;
  mimeType: string;
  dataUrl: string;
}> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access is not supported in this browser.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;

  try {
    await video.play();
    // Wait briefly for camera auto-exposure to stabilize
    await new Promise((r) => window.setTimeout(r, 650));

    const width = video.videoWidth || 480;
    const height = video.videoHeight || 360;
    const scale = Math.min(1, 560 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(160, Math.round(width * scale));
    canvas.height = Math.max(160, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to read camera frame.');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const imageBase64 = dataUrl.includes(',')
      ? dataUrl.slice(dataUrl.indexOf(',') + 1)
      : dataUrl;
    return {
      imageBase64,
      mimeType: 'image/jpeg',
      dataUrl,
    };
  } finally {
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }
}
