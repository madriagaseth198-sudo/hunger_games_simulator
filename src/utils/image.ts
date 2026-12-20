export interface CropResult {
  dataUrl: string | null;
  error: string | null;
}

export function cropImageFile(
  file: File,
  width: number,
  height: number,
  quality = 0.72,
): Promise<CropResult> {
  return new Promise((resolve) => {
    if (!file || !file.type.startsWith('image/')) {
      resolve({ dataUrl: null, error: `"${file?.name || 'file'}" is not a valid image file.` });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        resolve({ dataUrl: null, error: `Could not read "${file.name}".` });
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          if (img.width <= 0 || img.height <= 0) {
            resolve({ dataUrl: null, error: `"${file.name}" has invalid dimensions.` });
            return;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ dataUrl: null, error: 'Canvas is not available in this browser.' });
            return;
          }
          const scale = Math.max(width / img.width, height / img.height);
          const sw = width / scale;
          const sh = height / scale;
          ctx.drawImage(
            img,
            (img.width - sw) / 2,
            (img.height - sh) / 2,
            sw,
            sh,
            0,
            0,
            width,
            height,
          );
          resolve({ dataUrl: canvas.toDataURL('image/jpeg', quality), error: null });
        } catch {
          resolve({ dataUrl: null, error: `Could not process "${file.name}".` });
        }
      };
      img.onerror = () => resolve({ dataUrl: null, error: `Could not decode image "${file.name}".` });
      img.src = result;
    };
    reader.onerror = () => resolve({ dataUrl: null, error: `Could not read "${file.name}".` });
    reader.readAsDataURL(file);
  });
}
