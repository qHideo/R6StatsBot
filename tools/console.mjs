// Reads a WitherPanel server console, optionally sending one command.
// Usage: WITHERPANEL_API_KEY=... node tools/console.mjs <server-id> [seconds] [command]
import WebSocket from "ws";

const key = process.env.WITHERPANEL_API_KEY;
const id = process.argv[2];
const seconds = Number(process.argv[3] ?? 8);
const command = process.argv[4];
if (!key || !id) {
  console.error("Set WITHERPANEL_API_KEY and pass a server id");
  process.exit(2);
}

const response = await fetch(`https://witherpanel.com/api/client/servers/${id}/websocket`, {
  headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "User-Agent": "Mozilla/5.0" },
});
if (!response.ok) {
  console.error(`websocket credentials failed: HTTP ${response.status}`);
  process.exit(1);
}
const { data } = await response.json();
const socket = new WebSocket(data.socket, {
  headers: { Origin: "https://witherpanel.com", "User-Agent": "Mozilla/5.0" },
});

socket.on("open", () => socket.send(JSON.stringify({ event: "auth", args: [data.token] })));
socket.on("message", (raw) => {
  const message = JSON.parse(raw.toString());
  if (message.event === "console output") process.stdout.write(message.args.join(""));
  else if (message.event === "auth success" && command) {
    console.error(`> ${command}`);
    socket.send(JSON.stringify({ event: "send command", args: [command] }));
  } else if (message.event !== "token expiring" && message.event !== "token expired") {
    console.error(`[${message.event}]`);
  }
});
socket.on("error", (error) => console.error("socket error", error.message));
setTimeout(() => {
  socket.close();
  process.exit(0);
}, seconds * 1000);
