// Runtime-generated PBR surface maps for Orbit Rush.
// No third-party downloads, paid services, or network texture dependencies.
export function createEnvironmentTextures(THREE, renderer) {
  const anisotropy = Math.max(1, Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() || 1));
  const clampByte = value => Math.max(0, Math.min(255, Math.round(value)));

  function makeSurface({ size, seed, base, variation, repeat, roughness, normalStrength, details }) {
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = colorCanvas.height = size;
    const colorContext = colorCanvas.getContext('2d', { willReadFrequently: true });
    const colorImage = colorContext.createImageData(size, size);
    const heights = new Uint8Array(size * size);
    let state = seed >>> 0;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };

    for (let i = 0; i < heights.length; i++) {
      const noise = (random() - 0.5) * variation;
      const micro = (random() - 0.5) * variation * 0.34;
      const offset = i * 4;
      const height = clampByte(128 + noise * 1.8 + micro);
      heights[i] = height;
      colorImage.data[offset] = clampByte(base[0] + noise + micro * 0.55);
      colorImage.data[offset + 1] = clampByte(base[1] + noise + micro * 0.7);
      colorImage.data[offset + 2] = clampByte(base[2] + noise + micro * 0.45);
      colorImage.data[offset + 3] = 255;
    }
    colorContext.putImageData(colorImage, 0, 0);

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = heightCanvas.height = size;
    const heightContext = heightCanvas.getContext('2d', { willReadFrequently: true });
    const heightImage = heightContext.createImageData(size, size);
    for (let i = 0; i < heights.length; i++) {
      const offset = i * 4;
      const value = heights[i];
      heightImage.data[offset] = value;
      heightImage.data[offset + 1] = value;
      heightImage.data[offset + 2] = value;
      heightImage.data[offset + 3] = 255;
    }
    heightContext.putImageData(heightImage, 0, 0);
    details?.(colorContext, heightContext, random, size);

    const finalHeights = heightContext.getImageData(0, 0, size, size).data;
    const normalCanvas = document.createElement('canvas');
    normalCanvas.width = normalCanvas.height = size;
    const normalContext = normalCanvas.getContext('2d');
    const normalImage = normalContext.createImageData(size, size);
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = roughCanvas.height = size;
    const roughContext = roughCanvas.getContext('2d');
    const roughImage = roughContext.createImageData(size, size);

    const heightAt = (x, y) => finalHeights[(((y + size) % size) * size + ((x + size) % size)) * 4];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = y * size + x;
        const offset = index * 4;
        const left = heightAt(x - 1, y) / 255;
        const right = heightAt(x + 1, y) / 255;
        const up = heightAt(x, y - 1) / 255;
        const down = heightAt(x, y + 1) / 255;
        let nx = (left - right) * normalStrength;
        let ny = (up - down) * normalStrength;
        let nz = 1;
        const length = Math.hypot(nx, ny, nz) || 1;
        nx /= length;
        ny /= length;
        nz /= length;
        normalImage.data[offset] = clampByte((nx * 0.5 + 0.5) * 255);
        normalImage.data[offset + 1] = clampByte((ny * 0.5 + 0.5) * 255);
        normalImage.data[offset + 2] = clampByte((nz * 0.5 + 0.5) * 255);
        normalImage.data[offset + 3] = 255;

        const rough = clampByte(roughness + (128 - finalHeights[offset]) * 0.12);
        roughImage.data[offset] = rough;
        roughImage.data[offset + 1] = rough;
        roughImage.data[offset + 2] = rough;
        roughImage.data[offset + 3] = 255;
      }
    }
    normalContext.putImageData(normalImage, 0, 0);
    roughContext.putImageData(roughImage, 0, 0);

    const makeTexture = (canvas, colorSpace) => {
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeat[0], repeat[1]);
      texture.anisotropy = anisotropy;
      texture.colorSpace = colorSpace;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      return texture;
    };

    return {
      map: makeTexture(colorCanvas, THREE.SRGBColorSpace),
      roughnessMap: makeTexture(roughCanvas, THREE.NoColorSpace),
      normalMap: makeTexture(normalCanvas, THREE.NoColorSpace)
    };
  }

  const asphalt = makeSurface({
    size: 512, seed: 1701, base: [48, 54, 52], variation: 24, repeat: [3, 12], roughness: 224, normalStrength: 2.2,
    details(color, height, random, size) {
      for (let i = 0; i < 18; i++) {
        const x = 18 + random() * (size - 36);
        const y = 18 + random() * (size - 36);
        const rx = 8 + random() * 34;
        const ry = 5 + random() * 23;
        color.fillStyle = i % 2 ? 'rgba(13,18,17,0.17)' : 'rgba(150,155,148,0.08)';
        color.beginPath(); color.ellipse(x, y, rx, ry, random(), 0, Math.PI * 2); color.fill();
        height.fillStyle = i % 2 ? 'rgba(48,48,48,0.26)' : 'rgba(154,154,154,0.13)';
        height.beginPath(); height.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); height.fill();
      }
      for (let i = 0; i < 28; i++) {
        let x = 16 + random() * (size - 32);
        let y = 16 + random() * (size - 32);
        color.beginPath(); height.beginPath();
        color.moveTo(x, y); height.moveTo(x, y);
        const steps = 3 + Math.floor(random() * 5);
        for (let step = 0; step < steps; step++) {
          x += (random() - 0.5) * 26;
          y += 3 + random() * 18;
          color.lineTo(x, y); height.lineTo(x, y);
        }
        color.strokeStyle = 'rgba(16,21,20,0.72)'; color.lineWidth = 0.7 + random() * 1.1; color.stroke();
        height.strokeStyle = 'rgba(46,46,46,0.78)'; height.lineWidth = 1.2; height.stroke();
      }
      for (let i = 0; i < 1900; i++) {
        const x = random() * size, y = random() * size, r = 0.3 + random() * 1.1;
        const light = random() > 0.52;
        color.fillStyle = light ? 'rgba(176,180,169,0.18)' : 'rgba(8,12,11,0.2)';
        color.beginPath(); color.arc(x, y, r, 0, Math.PI * 2); color.fill();
        height.fillStyle = light ? 'rgba(190,190,190,0.25)' : 'rgba(64,64,64,0.28)';
        height.beginPath(); height.arc(x, y, r, 0, Math.PI * 2); height.fill();
      }
    }
  });

  const plaster = makeSurface({
    size: 256, seed: 2903, base: [188, 174, 148], variation: 21, repeat: [2, 2], roughness: 211, normalStrength: 1.65,
    details(color, height, random, size) {
      for (let i = 0; i < 34; i++) {
        const x = random() * size, y = random() * size, length = 18 + random() * 90;
        color.strokeStyle = 'rgba(91,70,48,0.075)'; color.lineWidth = 1 + random() * 3;
        color.beginPath(); color.moveTo(x, y); color.lineTo(x + (random() - 0.5) * 9, y + length); color.stroke();
        height.strokeStyle = 'rgba(105,105,105,0.16)'; height.lineWidth = 1.5;
        height.beginPath(); height.moveTo(x, y); height.lineTo(x + (random() - 0.5) * 9, y + length); height.stroke();
      }
      for (let i = 0; i < 14; i++) {
        let x = random() * size, y = random() * size;
        color.beginPath(); height.beginPath(); color.moveTo(x, y); height.moveTo(x, y);
        for (let step = 0; step < 5; step++) {
          x += (random() - 0.5) * 18; y += 4 + random() * 10;
          color.lineTo(x, y); height.lineTo(x, y);
        }
        color.strokeStyle = 'rgba(88,73,58,0.34)'; color.lineWidth = 0.7; color.stroke();
        height.strokeStyle = 'rgba(55,55,55,0.6)'; height.lineWidth = 1.1; height.stroke();
      }
    }
  });

  const brick = makeSurface({
    size: 256, seed: 4709, base: [137, 88, 66], variation: 26, repeat: [3, 2], roughness: 218, normalStrength: 2.0,
    details(color, height, random, size) {
      const rowHeight = 42, brickWidth = 82;
      color.fillStyle = '#796b5e'; color.fillRect(0, 0, size, size);
      height.fillStyle = '#828282'; height.fillRect(0, 0, size, size);
      for (let row = 0; row < Math.ceil(size / rowHeight); row++) {
        const offset = row % 2 ? -brickWidth / 2 : 0;
        for (let x = offset; x < size; x += brickWidth) {
          const left = Math.max(0, x + 3), top = row * rowHeight + 3;
          const width = Math.min(brickWidth - 6, size - left), h = rowHeight - 6;
          const palette = ['#985d47', '#ad7054', '#88513f', '#a2694f'];
          color.fillStyle = palette[Math.floor(random() * palette.length)];
          color.fillRect(left, top, width, h);
          color.strokeStyle = 'rgba(55,37,29,0.42)'; color.lineWidth = 1; color.strokeRect(left + 1, top + 1, width - 2, h - 2);
          height.fillStyle = '#a8a8a8'; height.fillRect(left, top, width, h);
          for (let fleck = 0; fleck < 18; fleck++) {
            const fx = left + random() * width, fy = top + random() * h;
            color.fillStyle = 'rgba(38,28,23,0.12)'; color.fillRect(fx, fy, 1 + random() * 2, 1 + random() * 2);
          }
        }
      }
    }
  });

  const timber = makeSurface({
    size: 256, seed: 6811, base: [132, 92, 56], variation: 25, repeat: [2, 1], roughness: 196, normalStrength: 1.8,
    details(color, height, random, size) {
      const boards = 6, boardHeight = size / boards;
      for (let board = 0; board <= boards; board++) {
        const y = board * boardHeight;
        color.strokeStyle = 'rgba(34,22,14,0.72)'; color.lineWidth = 2.3;
        color.beginPath(); color.moveTo(0, y); color.lineTo(size, y); color.stroke();
        height.strokeStyle = 'rgba(42,42,42,0.8)'; height.lineWidth = 3;
        height.beginPath(); height.moveTo(0, y); height.lineTo(size, y); height.stroke();
      }
      for (let i = 0; i < 170; i++) {
        const y = random() * size, x = random() * size;
        color.strokeStyle = random() > 0.5 ? 'rgba(45,27,15,0.22)' : 'rgba(232,184,112,0.14)';
        color.lineWidth = 0.45 + random() * 1.2;
        color.beginPath(); color.moveTo(0, y);
        color.bezierCurveTo(size * 0.28, y + (random() - 0.5) * 10, size * 0.68, y + (random() - 0.5) * 12, size, y + (random() - 0.5) * 8);
        color.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const x = random() * size, y = random() * size;
        color.strokeStyle = 'rgba(42,25,14,0.36)'; color.lineWidth = 1.5;
        color.beginPath(); color.ellipse(x, y, 5 + random() * 5, 2 + random() * 3, 0, 0, Math.PI * 2); color.stroke();
        height.strokeStyle = 'rgba(62,62,62,0.52)'; height.lineWidth = 1.4;
        height.beginPath(); height.ellipse(x, y, 6, 3, 0, 0, Math.PI * 2); height.stroke();
      }
    }
  });

  const concrete = makeSurface({
    size: 256, seed: 8123, base: [145, 145, 137], variation: 16, repeat: [2, 2], roughness: 224, normalStrength: 1.4,
    details(color, height, random, size) {
      for (let i = 1; i < 4; i++) {
        const p = (size / 4) * i;
        color.strokeStyle = 'rgba(63,66,62,0.2)'; color.lineWidth = 1.2;
        color.beginPath(); color.moveTo(p, 0); color.lineTo(p, size); color.stroke();
        height.strokeStyle = 'rgba(74,74,74,0.5)'; height.lineWidth = 1.8;
        height.beginPath(); height.moveTo(p, 0); height.lineTo(p, size); height.stroke();
      }
      for (let i = 0; i < 360; i++) {
        const x = random() * size, y = random() * size, r = 0.25 + random() * 0.8;
        color.fillStyle = 'rgba(54,57,53,0.12)'; color.beginPath(); color.arc(x, y, r, 0, Math.PI * 2); color.fill();
      }
    }
  });

  const metal = makeSurface({
    size: 256, seed: 113, base: [104, 114, 116], variation: 18,
    repeat: [2, 5], roughness: 188, normalStrength: 1.25,
    details(color, height, random, size) {
      // Fine, directional brushed-metal grain and a restrained scratch field.
      for (let i = 0; i < 46; i++) {
        const x = random() * size;
        const y = random() * size;
        const length = 8 + random() * 68;
        const darkness = 0.08 + random() * 0.18;
        color.strokeStyle = i % 3 === 0
          ? `rgba(225,232,230,${darkness})`
          : `rgba(18,25,27,${darkness})`;
        color.lineWidth = 0.35 + random() * 0.85;
        color.beginPath();
        color.moveTo(x, y);
        color.lineTo(x + (random() - 0.5) * 2.2, y + length);
        color.stroke();
        height.strokeStyle = i % 3 === 0 ? 'rgba(178,178,178,0.18)' : 'rgba(72,72,72,0.22)';
        height.lineWidth = 0.8;
        height.beginPath();
        height.moveTo(x, y);
        height.lineTo(x + (random() - 0.5) * 2.2, y + length);
        height.stroke();
      }
    }
  });

  return { asphalt, plaster, brick, timber, concrete, metal };
}
