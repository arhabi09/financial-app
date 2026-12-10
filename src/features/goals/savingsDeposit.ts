export interface SavingsDeposit {
  goalId: string
  walletId: string
  sourceId?: string
  amount?: number
  startDate?: string
}

export function savingsGoalPath(deposit: SavingsDeposit) {
  return `/goals/${encodeURIComponent(deposit.goalId)}`
}
