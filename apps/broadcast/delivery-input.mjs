// MP4/WebM fragments are not independently decodable. Preserve byte order and
// never discard part of a fragment or wait on RTMP in the recording path.
const block = 64 * 1024;
const warning = 8 * 1024 * 1024;
const limit = 32 * 1024 * 1024;

export function deliveryInput(stream, report, abort) {
  const pending = [];
  let bytes = 0, offset = 0;
  let writing = false, ending = false, closed = false, delayed = false;

  function close() {
    closed = true;
    pending.length = 0;
    bytes = 0;
  }
  function fail() {
    if (closed) return;
    close();
    abort();
  }
  function pump() {
    if (closed || writing) return;
    if (!pending.length) {
      if (ending) stream.end();
      return;
    }
    const head = pending[0];
    const piece = head.subarray(offset, offset + block);
    writing = true;
    try {
      stream.write(piece, error => {
        if (closed) return;
        if (error) return fail();
        writing = false;
        offset += piece.length;
        bytes -= piece.length;
        if (offset === head.length) {
          pending.shift();
          offset = 0;
        }
        if (delayed && bytes < warning / 2) {
          delayed = false;
          report('delivery_drained');
        }
        pump();
      });
    } catch { fail(); }
  }
  return {
    push(chunk) {
      if (closed || ending || !chunk.length) return;
      if (bytes + chunk.length > limit) {
        report('delivery_blocked');
        return fail();
      }
      pending.push(chunk);
      bytes += chunk.length;
      if (!delayed && bytes > warning) {
        delayed = true;
        report('delivery_buffering');
      }
      pump();
    },
    end() {
      if (closed || ending) return;
      ending = true;
      pump();
    },
    close
  };
}
