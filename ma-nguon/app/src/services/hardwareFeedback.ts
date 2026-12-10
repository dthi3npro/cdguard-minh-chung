export const JOURNAL_QUICK_PHRASES = ['Bón vôi CaCO3 quanh tán', 'Tưới giữ ẩm', 'Khơi rãnh thoát nước', 'Bón phân hữu cơ hoai mục'] as const;
export function playMeasurementBeep(context: AudioContext | null, alarm = false): boolean {
  if (!context || context.state !== 'running') return false;
  try {
    for (let i = 0; i < (alarm ? 2 : 1); i++) {
      const start = context.currentTime + i * 0.28, end = start + 0.16;
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(alarm ? 300 : 880, start);
      oscillator.connect(gain); gain.connect(context.destination);
      gain.gain.setValueAtTime(0.001, start); gain.gain.linearRampToValueAtTime(0.16, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start); oscillator.stop(end + 0.02);
    }
    return true;
  } catch { return false; }
}
/** Permissions API is advisory. Unsupported query must not block camera/microphone prompts. */
export async function permissionDenied(name: 'camera' | 'microphone') {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([
    Promise.resolve(navigator.permissions?.query({ name: name as PermissionName })).then(result => result?.state === 'denied'),
    new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), 1500); }),
  ]); }
  catch { return false; }
  finally { if (timer) clearTimeout(timer); }
}
export function cameraError(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError'
    ? 'Chưa được cấp quyền camera. Vào Cài đặt điện thoại → Ứng dụng → CDGuard → Quyền để cho phép. Bạn vẫn có thể chọn ảnh trong thư viện hoặc nhập mã cây.'
    : name === 'NotFoundError' ? 'Chưa tìm thấy camera. Bạn có thể chọn ảnh trong thư viện hoặc nhập mã cây.'
    : name === 'NotReadableError' ? 'Camera đang bận. Đóng ứng dụng đang dùng camera rồi thử lại, hoặc chọn ảnh trong thư viện.'
    : error instanceof Error ? error.message : 'Chưa mở được camera. Hãy chọn ảnh trong thư viện hoặc nhập mã cây.';
}
export function downloadText(text: string, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = document.createElement('a'); link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
