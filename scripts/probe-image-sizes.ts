import https from "node:https";

function getImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const buf = Buffer.concat(chunks);
        // Look for JPEG SOF0/SOF2 marker
        let offset = 0;
        if (buf[0] === 0xff && buf[1] === 0xd8) {
          offset = 2;
          while (offset < buf.length) {
            if (buf[offset] !== 0xff) { offset++; continue; }
            const marker = buf[offset + 1];
            if (marker === 0xc0 || marker === 0xc2) {
              const h = buf.readUInt16BE(offset + 5);
              const w = buf.readUInt16BE(offset + 7);
              return resolve({ width: w, height: h });
            }
            const len = buf.readUInt16BE(offset + 2);
            offset += 2 + len;
          }
        }
        // PNG
        if (buf.toString("ascii", 1, 4) === "PNG") {
          const w = buf.readUInt32BE(16);
          const h = buf.readUInt32BE(20);
          return resolve({ width: w, height: h });
        }
        resolve({ width: 0, height: 0 });
      });
    }).on("error", reject);
  });
}

async function main() {
  const whiteUrl = "https://res.cloudinary.com/rzrq1go8/image/upload/v1795769945/products/phone_cases/bqwuxmaxlvfmn6har7ow.jpg";
  const blackUrl = "https://res.cloudinary.com/rzrq1go8/image/upload/v1795769906/products/phone_cases/lk1iswfiwwno33yueevl.jpg";
  const iphoneUrl = "https://res.cloudinary.com/rzrq1go8/image/upload/v1795716063/products/phone_cases/qywm9al9z1hcp64n8orj.jpg";

  console.log("White size:", await getImageSize(whiteUrl));
  console.log("Black size:", await getImageSize(blackUrl));
  console.log("iPhone size:", await getImageSize(iphoneUrl));
}

main().catch(console.error);
