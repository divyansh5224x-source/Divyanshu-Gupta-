import { spawn } from 'node:child_process';

const server = spawn('npm', ['--prefix', 'server', 'run', 'dev'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

const client = spawn('npm', ['--prefix', 'client', 'run', 'dev'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

function shutdown(signal) {
  server.kill(signal);
  client.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

server.on('exit', (code) => {
  if (code && code !== 0) {
    client.kill('SIGTERM');
    process.exit(code);
  }
});

client.on('exit', (code) => {
  if (code && code !== 0) {
    server.kill('SIGTERM');
    process.exit(code);
  }
});
