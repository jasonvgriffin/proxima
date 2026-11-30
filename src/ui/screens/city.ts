import { unitIconTag } from '../../art/units';
import { FACTIONS } from '../../core/factions';
import type { Game } from '../../core/game';
import { rushPayments } from '../../core/rules';
import type { City } from '../../core/types';
import { esc } from '../text';

export function productionPrompt(game: Game, city: City): string {
  const designs = game.designsFor(city.factionId);
  const bank = city.buildBank > 0 ? `<p class="muted">${city.buildBank} minerals carry into the next order.</p>` : '';
  return `<div class="modal-back" data-testid="production-prompt"><div class="modal">
      <p class="eyebrow">Production</p>
      <h2>${esc(city.name)} needs a new order</h2>
      <p>The last unit is finished. Pick what to build next. The city will not repeat the previous order.</p>
      ${bank}
      <div class="build-list" data-testid="production-choices">
        ${designs.map((design) => `<button type="button" class="build-card" data-action="set-production" data-city="${city.id}" data-design="${design.id}" data-testid="produce-${design.id}">${unitIconTag({ role: design.role, domain: design.domain, chassis: design.chassis, specials: design.specials, name: design.name, color: FACTIONS[city.factionId].colors.main, deep: FACTIONS[city.factionId].colors.deep })}<span>${esc(design.name)}</span></button>`).join('')}
      </div>
    </div></div>`;
}

export function cityInspector(game: Game, city: City): string {
  const report = game.cityReport(city.id);
  const designs = game.designsFor(city.factionId);
  const waiting = city.needsOrder ? '<p data-testid="needs-order">Choose the next build. This city will not repeat the last order.</p>' : '';
  return `
      <h3>${esc(city.name)}</h3>
      ${waiting}
      <p class="muted">Population ${city.population}. Credits ${report?.credits ?? 0}/turn. Nutrients ${report?.yields.nutrients ?? 0} (need ${report?.need ?? 0}).</p>
      <div class="build-list" data-testid="build-list">
        ${designs.map((design) => `<button type="button" class="build-card ${city.production?.designId === design.id ? 'on' : ''}" data-action="set-production" data-city="${city.id}" data-design="${design.id}">${unitIconTag({ role: design.role, domain: design.domain, chassis: design.chassis, specials: design.specials, name: design.name, color: FACTIONS[city.factionId].colors.main, deep: FACTIONS[city.factionId].colors.deep })}<span>${esc(design.name)}</span></button>`).join('')}
      </div>
      <label>Production
        <select data-city="${city.id}" data-setting="production">
          <option value="">Choose a design</option>
          ${designs.map((design) => `<option value="${design.id}" ${city.production?.designId === design.id ? 'selected' : ''}>${esc(design.name)} (${design.cost})</option>`).join('')}
        </select>
      </label>
      ${city.production ? `<p>${city.production.progress} / ${city.production.cost}</p><button class="btn" data-action="rush" data-city="${city.id}" data-testid="rush-buy">Rush-buy (${rushPayments(city.production.cost - city.production.progress).credits} credits + stockpile)</button>` : ''}
      <p class="muted">Income is 1 credit per population plus 2, before social bonuses.</p>
      <button class="btn" data-action="show-tile" data-testid="show-tile">This tile</button>`;
}
