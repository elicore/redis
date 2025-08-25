const redisWasmFactory = require('./wasm/build/redis.js');

console.log('Testing response extraction with debug output...');

redisWasmFactory.default().then(Redis => {
  console.log('Redis WASM loaded successfully');
  
  // Initialize
  const result = Redis._redis_init();
  console.log('Redis init result:', result);
  
  try {
    console.log('\n=== Testing INCR command ===');
    const incrResult = Redis._redis_command('INCR counter');
    const response = Redis.UTF8ToString(incrResult);
    console.log('INCR response length:', response.length);
    console.log('INCR response (raw):', JSON.stringify(response));
    console.log('INCR response (display):', response);
    Redis._free(incrResult);
    
  } catch (error) {
    console.error('INCR command failed:', error.message);
  }
  
  try {
    console.log('\n=== Testing SET command ===');
    const setResult = Redis._redis_command('SET testkey testvalue');
    const response = Redis.UTF8ToString(setResult);
    console.log('SET response length:', response.length);
    console.log('SET response (raw):', JSON.stringify(response));
    console.log('SET response (display):', response);
    Redis._free(setResult);
    
  } catch (error) {
    console.error('SET command failed:', error.message);
  }
  
  // Cleanup
  Redis._redis_cleanup();
  console.log('Cleanup completed');
  
}).catch(err => {
  console.error('Failed to load Redis WASM:', err);
});