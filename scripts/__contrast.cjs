const fs = require("fs");
const path = require("path");

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walk("src");
let changed = 0;
for (const f of files) {
  const lines = fs.readFileSync(f, "utf8").split(/\r?\n/);
  let modified = false;
  const out = lines.map((line) => {
    if (!/text-(xs|sm|2xs|base)/.test(line)) return line;
    let n = line.replace(/(?<![\w-])text-accent(?!-strong|\/)/g, "text-accent-strong");
    n = n.replace(/hover:text-accent(?!-strong|\/)/g, "hover:text-accent-strong");
    if (n !== line) modified = true;
    return n;
  });
  if (modified) {
    fs.writeFileSync(f, out.join("\n"), "utf8");
    changed++;
  }
}
console.log("Changed", changed, "files");
