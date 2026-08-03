import { beforeAll } from 'vitest'
import { initSodium } from '../lib/crypto/sodium'

// Initialize libsodium before all tests
beforeAll(async () => {
  await initSodium()
  console.log('✓ libsodium initialized')
}, 10000)
