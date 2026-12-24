import { fromBufferPromise } from "yauzl";
import { SaxesParser } from "saxes";

// Keep sparse columns aligned without expanding repeated blank cells.
export async function readOds(bytes: Buffer) {
  const zip = await fromBufferPromise(bytes, { lazyEntries: true });
  try {
    for await (const entry of zip.eachEntry()) {
      if (entry.fileName !== "content.xml") continue;
      if (entry.uncompressedSize > 32 * 1024 * 1024 || entry.isEncrypted())
        throw Error("Unsupported spreadsheet");
      const parser = new SaxesParser();
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let output = "",
        column = 0,
        repeat = 1,
        copies = 1;
      let value = "",
        fallback = "",
        inCell = false,
        inText = false;
      let row: Record<number, string> = {};
      let hasData = false;
      function append(line: string) {
        if (output.length + line.length > 150000) throw Error("Too much text");
        output += line + "\n";
      }
      parser.on("doctype", () => {
        throw Error("Unexpected document type");
      });
      parser.on("opentag", ({ name, attributes: a }) => {
        if (name === "table:table")
          append(JSON.stringify({ sheet: a["table:name"] }));
        if (name === "table:table-row") {
          row = {};
          column = 0;
          copies = Number(a["table:number-rows-repeated"] || 1);
        }
        if (
          name === "table:table-cell" ||
          name === "table:covered-table-cell"
        ) {
          inCell = true;
          repeat = Number(a["table:number-columns-repeated"] || 1);
          value = "";
          fallback =
            a["office:date-value"]?.slice(0, 10) ||
            a["office:string-value"] ||
            a["office:value"] ||
            "";
        }
        if (inCell && name === "text:p") inText = true;
        if (inText && name === "text:s") value += " ";
      });
      parser.on("text", (text) => {
        if (inText) value += text;
      });
      parser.on("closetag", ({ name }) => {
        if (name === "text:p" && inText) {
          inText = false;
          value += " ";
        }
        if (
          name === "table:table-cell" ||
          name === "table:covered-table-cell"
        ) {
          inCell = false;
          const text = value.trim() || fallback;
          if (!Number.isSafeInteger(repeat) || repeat < 1)
            throw Error("Invalid column count");
          if (text) {
            if (repeat > 1024 || text.length * repeat > 150000)
              throw Error("Too many cells");
            for (let i = 0; i < repeat; i++) row[column + i] = text;
          }
          column += repeat;
        }
        if (name === "table:table-row" && Object.keys(row).length) {
          if (!Number.isSafeInteger(copies) || copies < 1 || copies > 1000)
            throw Error("Too many rows");
          const line = JSON.stringify(row);
          for (let i = 0; i < copies; i++) append(line);
          hasData = true;
        }
      });
      for await (const chunk of await zip.openReadStreamPromise(entry))
        parser.write(decoder.decode(chunk, { stream: true }));
      parser.write(decoder.decode()).close();
      if (hasData) return output;
    }
    throw Error("No spreadsheet data");
  } finally {
    zip.close();
  }
}
