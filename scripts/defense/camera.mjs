// Feed an in-memory pass to the real scanner without requesting a physical camera.
export async function simulateCamera(page, png) {
  await page.evaluate((source) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 640;
      const stream = canvas.captureStream(15);
      const draw = () => {
        canvas.getContext('2d').drawImage(image, 0, 0, 640, 640);
        if (stream.active) requestAnimationFrame(draw);
      };
      draw();
      return stream;
    };
  }, png);
}
