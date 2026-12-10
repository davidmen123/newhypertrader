import { describe, expect, it } from 'vitest';
import { polymarketMetrics } from './polymarketMetrics';
describe('Polymarket return metrics', () => {
  it('annualizes actual elapsed time and uses observed drawdown', () => {
    const days = 86400000;
    const result = polymarketMetrics([{ts:0,equity:100},{ts:180*days,equity:80},{ts:365*days,equity:110}]);
    expect(result.annual).toBeCloseTo(0.1);
    expect(result.calmar).toBeCloseTo(0.5);
    expect(result.maxDrawdown).toBeCloseTo(0.2);
    expect(result.sharpe).toBeNull();
  });
  it('computes Sortino using downside deviation across all daily returns', () => {
    const day = 86400000;
    let value = 100;
    const points = [{ts: 0, equity: value}];
    for (let i = 1; i <= 30; i++) { value *= i % 2 ? 1.02 : 0.99; points.push({ts: i * day, equity: value}); }
    expect(polymarketMetrics(points).sortino).toBeCloseTo(Math.sqrt(365) / Math.sqrt(2));
  });
  it('does not annualize less than 30 days or invent missing daily returns', () => {
    const result = polymarketMetrics([{ts:0,equity:100},{ts:29*86400000,equity:120}]);
    expect(result.annual).toBeNull();
    expect(result.sharpe).toBeNull();
  });
});
