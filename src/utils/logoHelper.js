/**
 * Processes an image element, extracting the logo and removing the grey-and-white
 * checkerboard background pattern dynamically to produce a clean, transparent logo.
 * @param {HTMLImageElement} imgElement 
 */
export function applyLogoTransparency(imgElement) {
  if (!imgElement) return;

  const processImage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = imgElement.naturalWidth || imgElement.width;
    canvas.height = imgElement.naturalHeight || imgElement.height;
    
    const ctx = canvas.getContext('2d');
    ctx.drawImage(imgElement, 0, 0);
    
    try {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i+1];
        const b = data[i+2];
        
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const diff = max - min;
        
        // Clean out checkerboard gray (low saturation) OR solid black background pixels
        if ((diff < 18 && max < 160 && min > 20) || (r < 15 && g < 15 && b < 15)) {
          data[i+3] = 0; // Set alpha channel to 0 (fully transparent)
        }
      }
      
      ctx.putImageData(imgData, 0, 0);
      imgElement.src = canvas.toDataURL();
    } catch (e) {
      console.warn("Could not extract transparent logo background due to cross-origin or canvas limits:", e);
    }
  };

  if (imgElement.complete) {
    processImage();
  } else {
    imgElement.onload = processImage;
  }
}
