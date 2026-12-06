document.querySelectorAll('[data-toggle-password]').forEach(button => {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.togglePassword);
    input.type = input.type === 'password' ? 'text' : 'password';
    button.textContent = input.type === 'password' ? 'Show' : 'Hide';
    button.setAttribute('aria-label', input.type === 'password' ? 'Show password' : 'Hide password');
  });
});
document.querySelectorAll('form[data-confirm]').forEach(form => {
  form.addEventListener('submit', event => {
    if (!window.confirm(form.dataset.confirm)) event.preventDefault();
  });
});
document.querySelectorAll('img[data-fallback]').forEach(img => {
  const fallback = () => { img.src = img.dataset.fallback; };
  img.addEventListener('error', fallback, {once: true});
  if (img.complete && !img.naturalWidth) fallback();
});
document.querySelectorAll('[data-go-back]').forEach(button => button.addEventListener('click', () => {
  if (window.history.length > 1) window.history.back(); else window.location.assign('/pets');
}));

// Preview a local photo without uploading it until the staff member saves.
document.querySelectorAll('[data-photo-upload]').forEach(section => {
  const input = section.querySelector('[data-photo-input]');
  const preview = section.querySelector('[data-photo-preview]');
  const feedback = section.querySelector('[data-photo-feedback]');
  const reset = section.querySelector('[data-photo-reset]');
  const original = preview.getAttribute('src');
  const originalAlt = preview.alt;
  const originalMessage = feedback.textContent;
  let objectUrl;
  function clearPreview() {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    preview.src = original;
    preview.alt = originalAlt;
    reset.hidden = true;
  }
  input.addEventListener('change', () => {
    clearPreview();
    const file = input.files[0];
    input.setCustomValidity('');
    input.removeAttribute('aria-invalid');
    feedback.classList.remove('photo-error');
    if (!file) { feedback.textContent = originalMessage; return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      const message = file.size > 5 * 1024 * 1024 ? 'Choose a photo smaller than 5 MB.' : 'Choose a JPG, PNG, or WebP image.';
      input.value = '';
      feedback.textContent = message;
      feedback.classList.add('photo-error');
      return;
    }
    objectUrl = URL.createObjectURL(file);
    preview.src = objectUrl;
    preview.alt = 'Preview of selected pet photo';
    feedback.textContent = file.name + ' · Ready to upload when you save.';
    reset.hidden = false;
  });
  reset.addEventListener('click', () => {
    input.value = '';
    input.setCustomValidity('');
    clearPreview();
    feedback.textContent = originalMessage;
    feedback.classList.remove('photo-error');
    input.focus();
  });
  window.addEventListener('pagehide', () => { if (objectUrl) URL.revokeObjectURL(objectUrl); });
});
