// Intel RFB Get Current Decimation Mode, inside ClientCutText.
export const decimationRequest = Uint8Array.of(6, 0, 0, 0, 0, 0, 0, 12, 0,
  75, 118, 109, 69, 120, 116, 67, 109, 100, 0, 1);

export function readDecimationResponse(message) {
  // The toolkit calls this handler only after the complete CutText is buffered.
  if (message.slice(0, 20) !== '\x03\0\0\0\0\0\0\x0e\0KvmExtCmd\0\x01') return;
  const mode = message.charCodeAt(20), active = message.charCodeAt(21);
  if (mode <= 3 && active <= 1) return { mode, active: active === 1 };
}

export function watchDecimation(processor, onStatus) {
  const handler = processor.stateProcessorFac?.getProcessor(4)?.serverCutTextHandler;
  if (!handler) return false;
  const handle = handler.handleServerCutText.bind(handler);
  handler.handleServerCutText = message => {
    const status = readDecimationResponse(message);
    if (status) { onStatus(status); return 22; }
    return handle(message);
  };
  return true;
}
