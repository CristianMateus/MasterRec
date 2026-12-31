// Only preloaded by the local integration test. No external provider or account.
import { registerHooks } from 'node:module';
import { EventEmitter } from 'node:events';

let current;
export class TikTokLiveConnection extends EventEmitter {
  constructor(name) {
    super();
    this.name = name;
  }
  async connect() {
    current = this;
    return { roomId: this.name === 'synthetic' ? '1001' : '1002' };
  }
  async fetchAvailableGifts() { return [{ id: '1', diamondCount: 25 }]; }
  async disconnect() {
    if (current === this) current = undefined;
  }
}
process.on('message', ({ event, data }) => current?.emit(event, data));
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'tiktok-live-connector') return { url: import.meta.url, shortCircuit: true };
    return next(specifier, context);
  }
});
