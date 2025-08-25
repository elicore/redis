const fs = require('fs');
const redisWasmFactory = require('./wasm/build/redis.js');

console.log('Testing crash pattern with detailed logging...');

redisWasmFactory.default().then(Redis => {
  console.log('Redis WASM loaded successfully');
  
  // Initialize
  const result = Redis._redis_init();
  console.log('Redis init result:', result);
  
  // Test multiple PING commands first
  console.log('=== Testing multiple PING commands ===');
  for (let i = 1; i <= 3; i++) {
    try {
      const pingResult = Redis._redis_command('PING');
      const response = Redis.UTF8ToString(pingResult);
      console.log(`PING ${i}: ${response.trim()}`);
      Redis._free(pingResult);
    } catch (error) {
      console.error(`PING ${i} failed:`, error.message);
      break;
    }
  }
  
  console.log('=== Testing PING then SET pattern ===');
  try {
    // First command: PING
    const pingResult = Redis._redis_command('PING');
    console.log('PING result:', Redis.UTF8ToString(pingResult).trim());
    Redis._free(pingResult);
    
    console.log('About to run SET command...');
    // Second command: SET (this should crash)
    const setResult = Redis._redis_command('SET testkey testvalue');
    console.log('SET result:', Redis.UTF8ToString(setResult).trim());
    Redis._free(setResult);
    
    console.log('SET command succeeded unexpectedly!');
  } catch (error) {
    console.error('Crash detected:', error.message);
    console.error('Stack trace:', error.stack);
  }
  
  // Cleanup
  try {
    Redis._redis_cleanup();
    console.log('Cleanup completed');
  } catch (error) {
    console.error('Cleanup failed:', error.message);
  }
}).catch(err => {
  console.error('Failed to load Redis WASM:', err);
});