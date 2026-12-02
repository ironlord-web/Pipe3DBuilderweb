async function processPhoto() {
  const fileInput = document.getElementById('photoInput');
  const status = document.getElementById('status');
  if (!fileInput.files.length) {
    status.textContent = 'Сначала выберите фото чертежа или трубы.';
    return;
  }

  status.textContent = 'Сжатие фото и отправка в бесплатный ИИ для построения всей 3D-схемы...';
  const file = fileInput.files[0];
  const base64Img = await resizeImageToBase64(file, 1024);

  const prompt = `Analyze this pipeline isometric drawing or pipe photo completely. Extract the entire 3D piping network as a JSON array of segments. Each segment must have: "from" (node int), "to" (node int), "x1", "y1", "z1", "x2", "y2", "z2" (relative coordinates in mm starting from 0,0,0; +Z is vertical up), "dn" (diameter in mm, min 18, max 10000), "type" ("pipe", "elbow", "tee", or "valve"), "branch" (string name). Return ONLY valid JSON array, no markdown.`;

  try {
    const response = await fetch('https://pollinations.ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai',
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: base64Img } }
          ]
        }]
      })
    });

    const data = await response.json();
    let content = data.choices[0].message.content.trim();
    content = content.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(content);

    if (Array.isArray(parsed) && parsed.length > 0) {
      segments = parsed.map((s, idx) => ({
        id: idx + 1,
        from: Number(s.from) || idx,
        to: Number(s.to) || idx + 1,
        x1: Number(s.x1) || 0,
        y1: Number(s.y1) || 0,
        z1: Number(s.z1) || 0,
        x2: Number(s.x2) || 0,
        y2: Number(s.y2) || 0,
        z2: Number(s.z2) || 0,
        dn: Math.min(10000, Math.max(18, Number(s.dn) || 25)),
        type: s.type || 'pipe',
        branch: s.branch || 'Авто-чертёж'
      }));
      renderAll();
      status.textContent = `Готово! ИИ построил всю 3D-модель целиком (${segments.length} участков).`;
    } else {
      status.textContent = 'ИИ не смог распознать узлы. Попробуйте более четкое фото.';
    }
  } catch (e) {
    status.textContent = 'Ошибка сети или формат ответа ИИ: ' + e.message;
  }
}

function resizeImageToBase64(file, maxDim) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
          else { w = Math.round(w * maxDim / h); h = maxDim; }
        }
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}
