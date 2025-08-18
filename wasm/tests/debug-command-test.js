#!/usr/bin/env node

/**
 * Debug Command Test for Redis WASM
 * Simple test to debug command execution issues
 */

const path = require('path');
const RedisWASM = require('../js/redis-wrapper.js');

async function debugTest() {
    console.log('🔍 Debug Command Test');
    console.log('===================');
    
    const redis = new RedisWASM();
    
    try {
        await redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            enablePersistence: false
        });
        
        console.log('✅ Redis initialized successfully');
        
        // Test PING command
        console.log('\n📌 Testing PING command...');
        try {
            const pingResult = await redis.command('PING');
            console.log(`PING result: '${pingResult}' (type: ${typeof pingResult})`);
        } catch (error) {
            console.log(`PING failed: ${error.message}`);
        }
        
        // Test SET command  
        console.log('\n📝 Testing SET command...');
        try {
            const setResult = await redis.command('SET', 'test_key', 'test_value');
            console.log(`SET result: '${setResult}' (type: ${typeof setResult})`);
        } catch (error) {
            console.log(`SET failed: ${error.message}`);
        }
        
        // Test EXISTS command to verify key was stored
        console.log('\n🔍 Testing EXISTS command...');
        try {
            const existsResult = await redis.command('EXISTS', 'test_key');
            console.log(`EXISTS result: '${existsResult}' (type: ${typeof existsResult})`);
        } catch (error) {
            console.log(`EXISTS failed: ${error.message}`);
        }
        
        // Test TYPE command to check key type
        console.log('\n📋 Testing TYPE command...');
        try {
            const typeResult = await redis.command('TYPE', 'test_key');
            console.log(`TYPE result: '${typeResult}' (type: ${typeof typeResult})`);
        } catch (error) {
            console.log(`TYPE failed: ${error.message}`);
        }
        
        // Test GET command
        console.log('\n📖 Testing GET command...');
        try {
            const getValue = await redis.command('GET', 'test_key');
            console.log(`GET result: '${getValue}' (type: ${typeof getValue})`);
        } catch (error) {
            console.log(`GET failed: ${error.message}`);
        }
        
        // Test KEYS command
        console.log('\n🗝️  Testing KEYS command...');
        try {
            const keysResult = await redis.command('KEYS', '*');
            console.log(`KEYS result:`, keysResult, `(type: ${typeof keysResult})`);
        } catch (error) {
            console.log(`KEYS failed: ${error.message}`);
        }
        
        // Test memory stats
        console.log('\n💾 Memory Stats:');
        const stats = redis.getStats();
        console.log(`Memory usage: ${stats.memoryUsage} bytes`);
        console.log(`Initialized: ${stats.initialized}`);
        
        await redis.close();
        
    } catch (error) {
        console.error('❌ Debug test failed:', error.message);
        console.error('Stack:', error.stack);
    }
}

if (require.main === module) {
    debugTest().catch(console.error);
}

module.exports = debugTest;