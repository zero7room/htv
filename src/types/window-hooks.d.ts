export {};

declare global {
  interface Window {
    start: () => Promise<void>;
    stop: () => void;
    __EXPORT_RECORDER__?: {
      emit: (event: unknown) => Promise<void>;
    };
  }
}
