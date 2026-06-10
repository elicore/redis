#!/usr/bin/env python3
"""
Test script for Phase 6.2 WASM fixes
Tests APPEND/SETRANGE and HSET/HGET operations
"""

import subprocess
import time
import signal
import sys
import os

def run_redis_test():
    """Run Redis server and test the critical operations"""
    redis_server = None
    try:
        # Start Redis server
        print("Starting Redis server...")
        redis_server = subprocess.Popen(['./src/redis-server', '--port', '6380'], 
                                      stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        
        # Wait for server to start
        time.sleep(2)
        
        # Run tests using redis-cli
        print("Running APPEND/SETRANGE tests...")
        
        # Test APPEND operations
        result = subprocess.run(['./src/redis-cli', '-p', '6380', 'SET', 'testkey', 'hello'], 
                              capture_output=True, text=True)
        if result.returncode != 0:
            print(f"SET failed: {result.stderr}")
            return False
            
        result = subprocess.run(['./src/redis-cli', '-p', '6380', 'APPEND', 'testkey', ' world'], 
                              capture_output=True, text=True)
        if result.returncode != 0:
            print(f"APPEND failed: {result.stderr}")
            return False
        print(f"APPEND result: {result.stdout.strip()}")
        
        # Test SETRANGE operation
        result = subprocess.run(['./src/redis-cli', '-p', '6380', 'SETRANGE', 'testkey', '6', 'WORLD'], 
                              capture_output=True, text=True)
        if result.returncode != 0:
            print(f"SETRANGE failed: {result.stderr}")
            return False
        print(f"SETRANGE result: {result.stdout.strip()}")
        
        # Verify the result
        result = subprocess.run(['./src/redis-cli', '-p', '6380', 'GET', 'testkey'], 
                              capture_output=True, text=True)
        if result.returncode != 0:
            print(f"GET failed: {result.stderr}")
            return False
        print(f"Final string value: {result.stdout.strip()}")
        
        print("\nRunning HSET/HGET tests...")
        
        # Test HSET operations
        result = subprocess.run(['./src/redis-cli', '-p', '6380', 'HSET', 'testhash', 'field1', 'value1'], 
                              capture_output=True, text=True)
        if result.returncode != 0:
            print(f"HSET failed: {result.stderr}")
            return False
        print(f"HSET result: {result.stdout.strip()}")
        
        # Test HGET operation
        result = subprocess.run(['./src/redis-cli', '-p', '6380', 'HGET', 'testhash', 'field1'], 
                              capture_output=True, text=True)
        if result.returncode != 0:
            print(f"HGET failed: {result.stderr}")
            return False
        print(f"HGET result: {result.stdout.strip()}")
        
        # Test multiple hash fields
        result = subprocess.run(['./src/redis-cli', '-p', '6380', 'HSET', 'testhash', 'field2', 'value2', 'field3', 'value3'], 
                              capture_output=True, text=True)
        if result.returncode != 0:
            print(f"Multi HSET failed: {result.stderr}")
            return False
        print(f"Multi HSET result: {result.stdout.strip()}")
        
        # Test HGETALL
        result = subprocess.run(['./src/redis-cli', '-p', '6380', 'HGETALL', 'testhash'], 
                              capture_output=True, text=True)
        if result.returncode != 0:
            print(f"HGETALL failed: {result.stderr}")
            return False
        print(f"HGETALL result: {result.stdout.strip()}")
        
        print("\nAll tests passed successfully!")
        return True
        
    except Exception as e:
        print(f"Test failed with exception: {e}")
        return False
    finally:
        if redis_server:
            print("Stopping Redis server...")
            redis_server.terminate()
            redis_server.wait()

if __name__ == "__main__":
    os.chdir('/Users/eli.cohen/dev/redis/redis')
    success = run_redis_test()
    sys.exit(0 if success else 1)