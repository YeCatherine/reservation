// A plain TCP pass-through to the API. The end-to-end flows stop and
// start it to take the app offline while the API (and its throw-away
// database) keeps running. Usage: node api-proxy.mjs <listen> <target>
import net from 'node:net';

const [listen = '5107', target = '5106'] = process.argv.slice(2);

net
  .createServer((client) => {
    const upstream = net.connect(Number(target), '127.0.0.1');
    client.pipe(upstream).pipe(client);
    const close = () => {
      client.destroy();
      upstream.destroy();
    };
    client.on('error', close);
    upstream.on('error', close);
  })
  .listen(Number(listen), '127.0.0.1', () =>
    console.log(`API proxy :${listen} -> :${target}`)
  );
