import config from '../capacitor.config'

// IndexedDB is tied to the WebView origin; changing it would orphan every stored record.
test('web origin is pinned to https://localhost', () => {
  expect(config.server?.androidScheme).toBe('https')
  expect(config.server?.hostname).toBe('localhost')
})
