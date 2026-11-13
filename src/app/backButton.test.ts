import { decideBack } from './backButton'

test('root route exits the app', () => expect(decideBack('/', true)).toBe('exit'))
test('inner route with history goes back', () => expect(decideBack('/budgets', true)).toBe('back'))
test('inner route without history exits', () => expect(decideBack('/budgets', false)).toBe('exit'))
