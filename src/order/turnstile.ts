type TurnstileOptions = { sitekey: string; action: string; callback: (token: string) => void; 'expired-callback': () => void; 'error-callback': () => boolean };
export type TurnstileApi = { render: (element: HTMLElement, options: TurnstileOptions) => string; reset: (id: string) => void; remove: (id: string) => void };
declare global { interface Window { turnstile?: TurnstileApi } }
let promise: Promise<TurnstileApi> | undefined;
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!promise) {
    promise = new Promise<TurnstileApi>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; script.async = true;
      script.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile unavailable'));
      script.onerror = () => { script.remove(); reject(new Error('Turnstile unavailable')); };
      document.head.appendChild(script);
    }).catch(error => { promise = undefined; throw error; });
  }
  return promise;
}
