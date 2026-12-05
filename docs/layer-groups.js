import { MAX_LAYERS } from './engine.js';
import { layerGroup, layerLocked, maskPixelBudget, rasterLayer } from './layer-effects.js';

function blocks(layers, grouped) {
  const result = [];
  for (const layer of layers) {
    const key = grouped ? layer.groupId ?? layer.id : layer.id;
    if (result.at(-1)?.key === key) result.at(-1).layers.push(layer);
    else result.push({ key, layers: [layer] });
  }
  return result;
}

export function connectLayerGroups(host) {
  const { actions, button, field, formWith, labelWith, open, close, project, active, change, clone, announce } = host;
  let selected = new Set();

  function update(layers, groups = project().groups ?? [], count = 0, activeId = active().id) {
    change(layers, layers.some((layer) => layer.id === activeId) ? activeId : layers.at(-1).id, count,
      groups.filter((group) => layers.some((layer) => layer.groupId === group.id)));
  }

  function editGroup(group, fields) {
    update(project().layers, project().groups.map((item) => item.id === group.id ? { ...item, ...fields } : item));
  }

  function groupLayers(chosen, newGroup) {
    const list = project().layers;
    const ids = new Set(chosen.map((layer) => layer.id));
    const insertion = Math.max(...chosen.map((layer) => list.indexOf(layer)));
    const groupLayers = chosen.map((layer) => ({ ...layer, groupId: newGroup.id }));
    const bounds = list[insertion].groupId;
    // Insert after the final existing sibling to avoid splitting its group.
    const after = bounds ? list.findLastIndex((layer) => layer.groupId === bounds) : insertion;
    const next = [...list.slice(0, after + 1).filter((layer) => !ids.has(layer.id)), ...groupLayers,
      ...list.slice(after + 1).filter((layer) => !ids.has(layer.id))];
    update(next, [...(project().groups ?? []), newGroup]);
    close();
  }

  function confirmRemove(layers, title) {
    const ids = new Set(layers.map((layer) => layer.id));
    const remaining = project().layers.filter((layer) => !ids.has(layer.id));
    if (!remaining.length) { announce('O desenho precisa de ao menos uma camada.'); return; }
    open(title, actions(button('Excluir', () => {
      update(remaining, undefined, layers.length + layers.filter((layer) => layer.mask).length);
      selected.clear();
      close();
    }, 'primary', 'layer-delete'), button('Cancelar', close, 'outlined', 'cancel')));
  }

  function duplicate(layers, group) {
    const doc = project();
    const ids = new Set(layers.map((layer) => layer.id));
    if (doc.layers.length + layers.length > MAX_LAYERS) { announce('Libere camadas antes de duplicar.'); return; }
    if ((doc.layers.filter((layer) => layer.mask).length + layers.filter((layer) => layer.mask).length)
      * doc.width * doc.height > maskPixelBudget) { announce('As cópias excederiam o orçamento de máscaras.'); return; }
    const copies = new Map(layers.map((layer) => [layer, clone(layer)]));
    let list;
    let groups = doc.groups ?? [];
    if (group) {
      const nextGroup = { ...group, id: crypto.randomUUID(), name: group.name.slice(0, 72) + ' (cópia)' };
      for (const layer of copies.values()) layer.groupId = nextGroup.id;
      const index = doc.layers.findLastIndex((layer) => ids.has(layer.id)) + 1;
      list = [...doc.layers.slice(0, index), ...copies.values(), ...doc.layers.slice(index)];
      groups = [...groups, nextGroup];
    } else list = doc.layers.flatMap((layer) => copies.has(layer) ? [layer, copies.get(layer)] : [layer]);
    update(list, groups, copies.size + layers.filter((layer) => layer.mask).length, [...copies.values()].at(-1).id);
    close();
  }

  function relocate(chosen, offset) {
    const doc = project();
    const groupId = chosen[0].groupId;
    const allRoot = chosen.every((layer) => !layer.groupId);
    if (!allRoot && !chosen.every((layer) => layer.groupId === groupId)) { announce('Selecione camadas de um mesmo grupo.'); return; }
    const list = blocks(doc.layers, allRoot);
    const ids = new Set(chosen.map((layer) => layer.id));
    const indices = offset > 0 ? [...list.keys()].reverse() : [...list.keys()];
    for (const index of indices) {
      const other = list[index + offset];
      if (!ids.has(list[index].key) || !other || ids.has(other.key)) continue;
      if (!allRoot && other.layers[0].groupId !== groupId) continue;
      [list[index], list[index + offset]] = [other, list[index]];
    }
    update(list.flatMap((block) => block.layers));
    close();
  }

  function addToGroup(layer) {
    const groups = (project().groups ?? []).filter((group) => !group.locked && group.id !== layer.groupId);
    if (!groups.length) return;
    const select = document.createElement('select');
    for (const group of groups) select.add(new Option(group.name, group.id));
    open('Mover para grupo', formWith('Mover camada', () => {
      const layers = project().layers.filter((item) => item.id !== layer.id);
      const position = layers.findLastIndex((item) => item.groupId === select.value) + 1;
      layers.splice(position, 0, { ...layer, groupId: select.value });
      update(layers);
      close();
    }, labelWith('Grupo', select)));
  }

  function removeFromGroup(layer) {
    const doc = project();
    const layers = doc.layers.filter((item) => item.id !== layer.id);
    const position = layers.findLastIndex((item) => item.groupId === layer.groupId) + 1;
    layers.splice(position || doc.layers.indexOf(layer), 0, { ...layer, groupId: undefined });
    update(layers);
    close();
  }

  function groupMenu(group) {
    const doc = project();
    const layers = doc.layers.filter((layer) => layer.groupId === group.id);
    const changeProperties = (fields) => {
      editGroup(group, fields);
      groupMenu(project().groups.find((item) => item.id === group.id));
    };
    const name = field('text', { value: group.name, maxLength: 80, required: true });
    const opacity = field('number', { value: Math.round(group.opacity * 100), min: 0, max: 100, required: true });
    const position = blocks(doc.layers, true);
    const index = position.findIndex((block) => block.key === group.id);
    const move = (offset) => {
      [position[index], position[index + offset]] = [position[index + offset], position[index]];
      update(position.flatMap((block) => block.layers));
      close();
    };
    const up = button('Subir grupo', () => move(1), 'outlined', 'layer-up');
    up.disabled = group.locked || index === position.length - 1;
    const down = button('Descer grupo', () => move(-1), 'outlined', 'layer-down');
    down.disabled = group.locked || index === 0;
    const ungroup = button('Desagrupar', () => {
      update(doc.layers.map((layer) => layer.groupId === group.id ? { ...layer, groupId: undefined } : layer));
      close();
    }, 'outlined', 'ungroup');
    const remove = button('Excluir grupo…', () => confirmRemove(layers, 'Excluir grupo e camadas?'), 'outlined', 'layer-delete');
    ungroup.disabled = remove.disabled = group.locked;
    open('Grupo · ' + group.name, formWith('Salvar grupo', () => {
      if (!name.value.trim()) return;
      editGroup(group, { name: name.value.trim(), opacity: opacity.valueAsNumber / 100 });
      close();
    }, labelWith('Nome do grupo', name), labelWith('Opacidade do grupo (%)', opacity)),
    actions(button(group.visible ? 'Ocultar grupo' : 'Mostrar grupo', () => changeProperties({ visible: !group.visible }), 'outlined', 'eye'),
      button(group.locked ? 'Desbloquear grupo' : 'Bloquear grupo', () => changeProperties({ locked: !group.locked }), 'outlined', 'lock'),
      button('Duplicar grupo', () => duplicate(layers, group), 'outlined', 'layer-copy'), up, down, ungroup, remove));
  }

  function organize() {
    const doc = project();
    selected = new Set([active().id]);
    const chosen = () => doc.layers.filter((layer) => selected.has(layer.id));
    const list = document.createElement('fieldset');
    list.className = 'organize-list';
    const controls = actions();
    const run = (action) => () => {
      if (chosen().length) action(chosen());
    };
    const buttons = [
      button('Criar grupo', run((layers) => {
        const name = field('text', { value: 'Grupo', maxLength: 80, required: true });
        open('Criar grupo', formWith('Agrupar camadas', () => {
          if (name.value.trim()) groupLayers(layers, { id: crypto.randomUUID(), name: name.value.trim(),
            visible: true, locked: false, collapsed: false, opacity: 1 });
        }, labelWith('Nome do grupo', name)));
      }), 'primary', 'group'),
      button('Duplicar seleção', run((layers) => duplicate(layers)), 'outlined', 'layer-copy'),
      button('Alternar visibilidade', run((layers) => {
        const show = layers.some((layer) => !layer.visible);
        update(doc.layers.map((layer) => selected.has(layer.id) ? { ...layer, visible: show } : layer));
        close();
      }), 'outlined', 'eye'),
      button('Alternar bloqueio', run((layers) => {
        const lock = layers.some((layer) => !layer.locked);
        update(doc.layers.map((layer) => selected.has(layer.id) ? { ...layer, locked: lock } : layer));
        close();
      }), 'outlined', 'lock'),
      button('Subir seleção', run((layers) => relocate(layers, 1)), 'outlined', 'layer-up'),
      button('Descer seleção', run((layers) => relocate(layers, -1)), 'outlined', 'layer-down'),
      button('Mover pixels…', run((layers) => {
        const x = field('number', { value: 0, min: -3200, max: 3200, required: true });
        const y = field('number', { value: 0, min: -3200, max: 3200, required: true });
        open('Mover camadas selecionadas', formWith('Aplicar deslocamento', () => {
          if (x.valueAsNumber || y.valueAsNumber) {
            const copies = new Map(layers.map((layer) => [layer, clone(layer, x.valueAsNumber, y.valueAsNumber)]));
            update(doc.layers.map((layer) => copies.get(layer) ?? layer), undefined, copies.size + layers.filter((layer) => layer.mask).length);
          }
          close();
        }, labelWith('Deslocamento X (px)', x), labelWith('Deslocamento Y (px)', y)));
      }), 'outlined', 'transform'),
      button('Excluir seleção…', run((layers) => confirmRemove(layers, 'Excluir camadas selecionadas?')), 'outlined', 'layer-delete')
    ];
    controls.append(...buttons);
    function availability() {
      const layers = chosen();
      const canChange = layers.length > 0 && !layers.some((layer) => layerGroup(doc, layer)?.locked);
      for (const [index, action] of buttons.entries()) action.disabled = index === 2 || index === 3
        ? !layers.length : !canChange || (index === 6 && !layers.every((layer) => rasterLayer(layer) && !layerLocked(doc, layer)));
    }
    for (const layer of [...doc.layers].reverse()) {
      const checkbox = field('checkbox', { checked: selected.has(layer.id) });
      checkbox.onchange = () => {
        if (checkbox.checked) selected.add(layer.id);
        else selected.delete(layer.id);
        availability();
      };
      list.append(labelWith('Selecionar camada ' + layer.name, checkbox, true));
    }
    availability();
    open('Organizar camadas', list, controls);
  }

  return { organize, groupMenu, addToGroup, removeFromGroup, toggleCollapsed: (group) => editGroup(group, { collapsed: !group.collapsed }) };
}
