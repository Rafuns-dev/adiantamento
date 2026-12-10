export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function isImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name);
}

export function isPdfFile(file: File): boolean {
  if (file.type === 'application/pdf') return true;
  return /\.pdf$/i.test(file.name);
}

export function isXmlFile(file: File): boolean {
  if (file.type === 'application/xml' || file.type === 'text/xml') return true;
  return /\.xml$/i.test(file.name);
}

/**
 * Lê apenas os primeiros 64 KB do arquivo para descobrir largura/altura de PNG, JPEG ou WebP
 * sem carregar fotos gigantes (12–50 MP) na memória RAM do celular.
 */
async function readImageDimensionsFromHeader(
  file: File
): Promise<{ width: number; height: number } | null> {
  try {
    const buffer = await file.slice(0, 65536).arrayBuffer();
    const view = new DataView(buffer);
    if (view.byteLength < 24) return null;

    // PNG
    if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
      return { width: view.getUint32(16), height: view.getUint32(20) };
    }

    // JPEG (procura marcadores SOF0..SOF3)
    if (view.getUint16(0) === 0xffd8) {
      let offset = 2;
      while (offset + 8 < view.byteLength) {
        if (view.getUint8(offset) !== 0xff) break;
        const marker = view.getUint8(offset + 1);
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
          offset += 2;
          continue;
        }
        const segLen = view.getUint16(offset + 2);
        if (segLen < 2) break;
        if (marker >= 0xc0 && marker <= 0xc3 && offset + 8 < view.byteLength) {
          return {
            height: view.getUint16(offset + 5),
            width: view.getUint16(offset + 7),
          };
        }
        offset += 2 + segLen;
      }
    }

    // WebP (RIFF....WEBP)
    if (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250 && view.byteLength >= 30) {
      const chunk = view.getUint32(12);
      if (chunk === 0x56503858 && view.byteLength >= 30) {
        const w = 1 + (view.getUint8(24) | (view.getUint8(25) << 8) | (view.getUint8(26) << 16));
        const h = 1 + (view.getUint8(27) | (view.getUint8(28) << 8) | (view.getUint8(29) << 16));
        return { width: w, height: h };
      }
    }
  } catch {
    // fallback silencioso
  }
  return null;
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
      return;
    }
    try {
      const url = canvas.toDataURL(mimeType, quality);
      resolve(dataUrlToBlob(url));
    } catch {
      resolve(null);
    }
  });
}

function computeTargetDimensions(width: number, height: number, maxDimension: number) {
  let w = width;
  let h = height;
  if (w > maxDimension || h > maxDimension) {
    if (w >= h) {
      h = Math.max(1, Math.round((h * maxDimension) / w));
      w = maxDimension;
    } else {
      w = Math.max(1, Math.round((w * maxDimension) / h));
      h = maxDimension;
    }
  }
  return { width: w, height: h };
}

/**
 * Redimensiona e comprime imagens (fotos de celular/câmera) para JPEG leve (~45-120 KB),
 * usando `createImageBitmap` com decodificação reduzida e `URL.createObjectURL` para evitar
 * estourar a memória RAM em celulares Android.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 960,
  quality = 0.65
): Promise<{ dataUrl: string; file: File }> {
  if (typeof document === 'undefined') {
    const rawDataUrl = await readFileAsDataUrl(file);
    return { dataUrl: rawDataUrl, file };
  }

  const dims = await readImageDimensionsFromHeader(file);

  // Se já for um JPEG pequeno dentro da resolução alvo, evita decodificar e recompactar novamente
  if (
    file.type === 'image/jpeg' &&
    file.size <= 160 * 1024 &&
    dims &&
    Math.max(dims.width, dims.height) <= maxDimension
  ) {
    const dataUrl = await readFileAsDataUrl(file);
    return { dataUrl, file };
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'imagem';

  // Caminho principal: createImageBitmap reduz a imagem já durante a decodificação nativa (C++)
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      const shouldPreResize = dims
        ? Math.max(dims.width, dims.height) > maxDimension
        : file.size > 220 * 1024;
      const options: ImageBitmapOptions = shouldPreResize
        ? { resizeWidth: maxDimension, resizeQuality: 'medium' }
        : {};
      bitmap = await createImageBitmap(file, options);

      const target = computeTargetDimensions(bitmap.width, bitmap.height, maxDimension);
      const canvas = document.createElement('canvas');
      canvas.width = target.width;
      canvas.height = target.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, target.width, target.height);
        ctx.drawImage(bitmap, 0, 0, target.width, target.height);
      }

      bitmap.close();
      bitmap = null;

      const blob = await canvasToBlobAsync(canvas, 'image/jpeg', quality);
      canvas.width = 0;
      canvas.height = 0;

      if (blob) {
        const compressedFile = new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
        if (compressedFile.size >= file.size && (file.type === 'image/jpeg' || file.type === 'image/png')) {
          const rawDataUrl = await readFileAsDataUrl(file);
          return { dataUrl: rawDataUrl, file };
        }
        const dataUrl = await readFileAsDataUrl(compressedFile);
        return { dataUrl, file: compressedFile };
      }
    } catch {
      if (bitmap) {
        try {
          bitmap.close();
        } catch {
          // ignore
        }
      }
    }
  }

  // Fallback sem base64 gigante: usa ObjectURL em vez de readFileAsDataUrl antes de decodificar
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Falha ao carregar imagem.'));
      el.src = objectUrl;
    });

    const target = computeTargetDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, maxDimension);
    if (!target.width || !target.height) {
      const rawDataUrl = await readFileAsDataUrl(file);
      return { dataUrl: rawDataUrl, file };
    }

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const rawDataUrl = await readFileAsDataUrl(file);
      return { dataUrl: rawDataUrl, file };
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.drawImage(img, 0, 0, target.width, target.height);

    const blob = await canvasToBlobAsync(canvas, 'image/jpeg', quality);
    canvas.width = 0;
    canvas.height = 0;

    if (!blob) {
      const rawDataUrl = await readFileAsDataUrl(file);
      return { dataUrl: rawDataUrl, file };
    }

    const compressedFile = new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
    if (compressedFile.size >= file.size && (file.type === 'image/jpeg' || file.type === 'image/png')) {
      const rawDataUrl = await readFileAsDataUrl(file);
      return { dataUrl: rawDataUrl, file };
    }
    const dataUrl = await readFileAsDataUrl(compressedFile);
    return { dataUrl, file: compressedFile };
  } catch {
    const rawDataUrl = await readFileAsDataUrl(file);
    return { dataUrl: rawDataUrl, file };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareUploadFile(
  file: File,
  maxDimension = 960,
  quality = 0.65
): Promise<{ dataUrl: string; file: File }> {
  if (isImageFile(file)) {
    return compressImageToDataUrl(file, maxDimension, quality);
  }
  const dataUrl = await readFileAsDataUrl(file);
  return { dataUrl, file };
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [header, base64] = dataUrl.split(',');
    if (!header || !base64) return null;
    const mimeMatch = header.match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export function decodeTextFromDataUrl(dataUrl: string): string | null {
  try {
    const [, base64] = dataUrl.split(',');
    if (!base64) return null;
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return null;
  }
}

export function downloadFile(fileName: string, fileData?: string, fallbackText?: string) {
  let blobUrl: string | null = null;
  let href = '';

  if (fileData) {
    const blob = dataUrlToBlob(fileData);
    if (blob) {
      blobUrl = URL.createObjectURL(blob);
      href = blobUrl;
    } else {
      href = fileData;
    }
  } else {
    const content = fallbackText || `Documento AMETA Serviços\nArquivo: ${fileName}\nGerado em: ${new Date().toLocaleString('pt-BR')}`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    blobUrl = URL.createObjectURL(blob);
    href = blobUrl;
  }

  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (blobUrl) {
    setTimeout(() => URL.revokeObjectURL(blobUrl!), 1000);
  }
}
