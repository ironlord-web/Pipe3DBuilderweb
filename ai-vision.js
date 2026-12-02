async function processPhoto() {
  const fileInput = document.getElementById('photoInput');
  const status = document.getElementById('status');
  if (!fileInput.files.length) {
    status.textContent = 'Сначала выберите фото чертежа.';
    return;
  }

  status.textContent = 'Обработка чертежа и распознавание координат...';
  const file = fileInput.files[0];
  const base64Img = await resizeImageToBase64(file, 1024);

  const prompt = 'Analyze this piping isometric drawing. Return ONLY a JSON array of segments: [{"from":0,"to":1,"x1":0,"y1":0,"z1":0,"x2":800,"y2":0,"z2":0,"dn":25,"type":"pipe","branch":"Основная"}]. +Z is up. Min dn 18, max 10000. No markdown.';

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    const response = await fetch('https://pollinations.ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: 'openai',
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: base64Img } }] }]
      })
    });
    clearTimeout(timeoutId);

    const data = await response.json();
    let content = data.choices[0].message.content.replace(/```json/g, '').replace(/```/g, '').trim();
    const match = content.match(/\[[\s\S]*\]/);
    if (!match) throw new Error('ИИ вернул не JSON: ' + content.slice(0, 60));
    
    const parsed = JSON.parse(match[0]);
    if (Array.isArray(parsed) && parsed.length > 0) {
      segments = parsed.map((s, idx) => ({
        id: idx + 1,
        from: Number(s.from) || idx,
        to: Number(s.to) || idx + 1,
        x1: Number(s.x1) || 0, y1: Number(s.y1) || 0, z1: Number(s.z1) || 0,
        x2: Number(s.x2) || 0, y2: Number(s.y2) || 0, z2: Number(s.z2) || 0,
        dn: Math.min(10000, Math.max(18, Number(s.dn) || 25)),
        type: s.type || 'pipe',
        branch: s.branch || 'Авто-чертёж'
      }));
      renderAll();
      status.textContent = `Успешно! Построено участков: ${segments.length}.`;
    }
  } catch (e) {
    status.textContent = 'Внешний ИИ заблокирован сетью или не ответил (' + e.message + '). Переключаем на локальный ввод/OCR...';
    runLocalFallback();
  }
}

function runLocalFallback() {
  alert('Внешний ИИ-сервер недоступен в вашей сети. Вы можете сразу строить трубу через блок №2 (Ручной ввод) или открыть сайт с мобильного интернета на телефоне.');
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
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}
