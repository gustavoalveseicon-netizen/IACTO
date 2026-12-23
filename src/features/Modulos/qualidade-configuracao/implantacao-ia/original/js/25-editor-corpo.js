// Implantação IA · editor visual do corpo
// Editor de seções e campos usado no corpo dos alertas, caixas do PDF e conteúdo de Consumos.
// Portado do módulo original do IACTO.

        document.addEventListener('DOMContentLoaded', () => {
            // Estado da Aplicação
            const state = {
                title: "Título 1",
                titleFontSize: "18",
                globalStyle: {
                    fontFamily: "Arial, sans-serif",
                    fontSize: "12",
                    fontColor: "#000000",
                    fieldHeight: "18",
                    sectionStyle: {
                        fontSize: "14",
                        bgColor: "#f2f2f2",
                        transparentBg: true,
                        showBorders: true,
                        showUnderline: true
                    }
                },
                sections: [],
                fieldCounter: 0,
                sectionCounter: 0,
                selectedFieldId: null,
                selectedFieldIds: [],
                selectedSectionId: null
            };

            // Referências DOM
            const sectionsContainer = document.getElementById('sections-container');
            const addSectionBtn = document.getElementById('add-section-btn');

            // Paineis
            const noSelectionPanel = document.getElementById('no-selection');
            const fieldPropertiesPanel = document.getElementById('field-properties');
            const sectionPropertiesPanel = document.getElementById('section-properties');

            // Drag and Drop de Componentes (Sidebar). A paleta de campos do fluxo é
            // um acordeão (etapa › subformulário): cada corpo ganha o seu próprio
            // Sortable em `ligarSortablesPaleta`, porque o modo clone do Sortable
            // reinsere o clone com `rootEl.insertBefore(...)` e exige que o item
            // seja filho DIRETO do contêiner — um único Sortable em
            // #component-list com itens aninhados lançaria DOMException no drop.
            const paletaSortables = [];
            // Liga o arraste na paleta de campos.
            function ligarSortablesPaleta() {
                while (paletaSortables.length) { try { paletaSortables.pop().destroy(); } catch (_) { /* já removido */ } }
                document.querySelectorAll('#component-list .campos-etapa-body').forEach(body => {
                    paletaSortables.push(new Sortable(body, {
                        group: { name: 'shared', pull: 'clone', put: false },
                        animation: 150,
                        sort: false,
                        // só os campos; o <details> aninhado do subformulário não se arrasta
                        // (o item dentro dele é capturado pelo Sortable do próprio corpo)
                        draggable: '.component-item'
                    }));
                });
            }
            // Controles genéricos (Texto, Caixa, Área, Imagem) — mesma origem compartilhada
            new Sortable(document.getElementById('controles-list'), {
                group: { name: 'shared', pull: 'clone', put: false },
                animation: 150,
                sort: false,
                draggable: '.component-item'
            });

            // Adicionar Seção
            addSectionBtn.addEventListener('click', () => {
                addSection("NOVA SEÇÃO " + (state.sectionCounter + 1));
            });

            // Adiciona uma seção ao documento.
            function addSection(title) {
                state.sectionCounter++;
                const secId = `sec-${state.sectionCounter}`;

                const ss = state.globalStyle.sectionStyle || {};
                const sectionData = {
                    id: secId,
                    title: title,
                    fontSize: ss.fontSize || "14",
                    bgColor: ss.bgColor || "#f2f2f2",
                    transparentBg: ss.transparentBg !== false,
                    showBorders: ss.showBorders !== false,
                    showUnderline: ss.showUnderline !== false,
                    fields: []
                };
                state.sections.push(sectionData);

                renderSection(sectionData);
            }

            // Desenha uma seção.
            function renderSection(sectionData) {
                const secEl = document.createElement('div');
                secEl.className = 'section-block';
                secEl.dataset.id = sectionData.id;

                const bgColor = sectionData.transparentBg === false ? (sectionData.bgColor || '#f2f2f2') : 'transparent';
                const textColor = sectionData.textColor || '#000000';
                const borderStyle = sectionData.showBorders === false ? 'border-color: transparent;' : '';
                const titleBorderStyle = sectionData.showBorders === false ? 'border: none;' : '';
                const underlineStyle = sectionData.showUnderline === false ? 'border-bottom: none;' : '';
                const titleDisplayStyle = sectionData.showTitle === false ? 'display: none;' : '';

                secEl.innerHTML = `
            <div class="section-title" data-sec-id="${sectionData.id}" style="font-size: ${sectionData.fontSize || '14'}px; background-color: ${bgColor}; color: ${textColor}; ${underlineStyle} ${titleBorderStyle} ${titleDisplayStyle}">${sectionData.title}</div>
            <table class="section-table" style="${borderStyle}">
                <tr>
                    <td class="field-dropzone" data-sec-id="${sectionData.id}" style="${borderStyle}">
                        <!-- Campos cairão aqui -->
                    </td>
                </tr>
            </table>
        `;

                sectionsContainer.appendChild(secEl);

                // Selecionar seção ao clicar no bloco (título ou área vazia)
                secEl.addEventListener('click', (e) => {
                    e.stopPropagation();
                    selectSection(sectionData.id);
                });

                // Configurar Dropzone
                const dropzone = secEl.querySelector('.field-dropzone');
                new Sortable(dropzone, {
                    group: 'shared',
                    animation: 150,
                    onAdd: function (evt) {
                        const itemEl = evt.item;

                        // Caso 1: mover um campo existente de outra seção (tem data-id)
                        if (itemEl.dataset.id) {
                            const fieldId = itemEl.dataset.id;
                            const fromSecId = evt.from.dataset.secId;
                            const toSecId = evt.to.dataset.secId;
                            const fromSection = state.sections.find(s => s.id === fromSecId);
                            const toSection = state.sections.find(s => s.id === toSecId);

                            if (fromSection && toSection) {
                                const idx = fromSection.fields.findIndex(f => f.id === fieldId);
                                if (idx > -1) {
                                    const [moved] = fromSection.fields.splice(idx, 1);
                                    const newIndex = evt.newIndex;
                                    if (newIndex !== undefined && newIndex < toSection.fields.length) {
                                        toSection.fields.splice(newIndex, 0, moved);
                                    } else {
                                        toSection.fields.push(moved);
                                    }
                                }
                            }
                            // O elemento DOM já foi movido pelo Sortable; mantém. Só ressincroniza a ordem.
                            reorderFields(toSecId);
                            return;
                        }

                        // Caso 2: campo novo vindo da barra (tem data-type). Quando é
                        // um campo do fluxo, vem também a tag e o rótulo do ACTO.
                        const type = itemEl.dataset.type;
                        const tag = { tag: itemEl.dataset.tag, rotulo: itemEl.dataset.rotulo };
                        itemEl.parentNode.removeChild(itemEl);
                        addFieldToSection(sectionData.id, type, evt.newIndex, tag);
                    },
                    onUpdate: function (evt) {
                        // Reordenar no state (mesma seção)
                        reorderFields(sectionData.id);
                    }
                });
            }

            // Adiciona um campo a uma seção.
            function addFieldToSection(sectionId, type, index, tagInfo) {
                state.fieldCounter++;
                const fieldId = `${state.fieldCounter}`;

                const section = state.sections.find(s => s.id === sectionId);

                let labelText = "Novo Campo";
                if (type === "LABEL") labelText = "Texto Explicativo";
                if (type === "IMAGE") labelText = "Logotipo / Imagem";

                // Campo do fluxo: o valor impresso é a TAG do ACTO (o
                // generateExportHTML usa o identifier como placeholder), e o
                // rótulo vem do nome do campo no formulário.
                let identifier = `CAMPO_${fieldId}`;
                if (type === "TAG" && tagInfo && tagInfo.tag) {
                    type = "TEXTBOX";
                    identifier = tagInfo.tag;
                    labelText = tagInfo.rotulo || tagInfo.tag;
                }

                const fieldData = {
                    id: fieldId,
                    name: `Campo_${fieldId}`,
                    identifier: identifier,
                    type: type,
                    label: labelText,
                    url: type === "IMAGE" ? "cole o endereço da imagem (web) aqui" : "",
                    width: "12",
                    fontSize: state.globalStyle.fontSize || "12",
                    bold: false,
                    italic: false,
                    textAlign: "left",
                    verticalAlign: "top",
                    marginLeft: "0"
                };

                if (index !== undefined && index < section.fields.length) {
                    section.fields.splice(index, 0, fieldData);
                } else {
                    section.fields.push(fieldData);
                }

                renderField(sectionId, fieldData, index);
                selectField(fieldId);
            }

            // Desenha um campo na seção.
            function renderField(sectionId, fieldData, index) {
                const dropzone = document.querySelector(`.field-dropzone[data-sec-id="${sectionId}"]`);

                const fieldEl = document.createElement('div');
                fieldEl.className = 'field-wrapper';
                fieldEl.dataset.id = fieldData.id;
                // largura e deslocamento na grade de 12 colunas (bootstrap)
                const wCols = Math.min(12, Math.max(1, parseInt(fieldData.width, 10) || 12));
                const mlCols = Math.min(11, Math.max(0, parseInt(fieldData.marginLeft, 10) || 0));
                fieldEl.style.width = (wCols / 12 * 100).toFixed(4) + "%";
                fieldEl.style.textAlign = fieldData.textAlign || "left";
                fieldEl.style.marginLeft = mlCols ? (mlCols / 12 * 100).toFixed(4) + "%" : "0";

                if (fieldData.verticalAlign === 'middle') fieldEl.style.alignSelf = 'center';
                else if (fieldData.verticalAlign === 'bottom') fieldEl.style.alignSelf = 'flex-end';
                else fieldEl.style.alignSelf = 'flex-start';

                // Renderização visual baseada no tipo
                let innerHtml = '';
                const placeholder = `${fieldData.identifier || fieldData.name}`;
                const fontSize = fieldData.fontSize || '12';

                // Rótulo vazio não gera elemento (é o "sem rótulo" do Designer; o
                // corpo importado do ACTO chega assim, só com a tag).
                const rot = fieldData.label
                    ? `<span class="doc-label" style="font-size: ${fontSize}px;">${fieldData.label}</span>` : '';
                if (fieldData.type === 'LABEL') {
                    const fontWeight = fieldData.bold ? 'bold' : 'normal';
                    const fontStyle = fieldData.italic ? 'italic' : 'normal';
                    innerHtml = `<span class="doc-label" style="font-size: ${fontSize}px; margin-bottom: 0; font-weight: ${fontWeight}; font-style: ${fontStyle};">${fieldData.label}</span>`;
                } else if (fieldData.type === 'TEXTAREA') {
                    innerHtml = `
                ${rot}
                <div class="doc-input-line" style="min-height: 60px;">${placeholder}</div>
            `;
                } else if (fieldData.type === 'IMAGE') {
                    const imageUrl = fieldData.url || "https://via.placeholder.com/150";
                    innerHtml = `
                ${rot}
                <div style="text-align: center; border: 1px dashed #ccc; padding: 10px;">
                    <img src="${imageUrl}" style="max-width: 100%; max-height: 150px; display: block; margin: 0 auto;" alt="Preview">
                </div>
            `;
                } else {
                    innerHtml = `
                ${rot}
                <div class="doc-input-line">${placeholder}</div>
            `;
                }

                fieldEl.innerHTML = innerHtml;

                fieldEl.addEventListener('click', (e) => {
                    e.stopPropagation();
                    selectField(fieldData.id, e.shiftKey);
                });

                // Inserir na posição correta
                if (index !== undefined && index < dropzone.children.length) {
                    dropzone.insertBefore(fieldEl, dropzone.children[index]);
                } else {
                    dropzone.appendChild(fieldEl);
                }
            }

            // Reordena os campos conforme a tela.
            function reorderFields(sectionId) {
                const dropzone = document.querySelector(`.field-dropzone[data-sec-id="${sectionId}"]`);
                const section = state.sections.find(s => s.id === sectionId);

                const newFieldsOrder = [];
                Array.from(dropzone.children).forEach(child => {
                    const fieldId = child.dataset.id;
                    if (fieldId) {
                        const field = section.fields.find(f => f.id === fieldId);
                        if (field) newFieldsOrder.push(field);
                    }
                });

                section.fields = newFieldsOrder;
            }

            // ── Copiar / Colar / Duplicar ────────────────────
            let clipboard = null; // { kind: 'field'|'section', data: {...} }

            function renderAllSections() {
                sectionsContainer.innerHTML = '';
                state.sections.forEach(sec => renderSection(sec));
                state.sections.forEach(sec => {
                    const dz = document.querySelector(`.field-dropzone[data-sec-id="${sec.id}"]`);
                    if (dz) {
                        dz.innerHTML = '';
                        sec.fields.forEach((f, idx) => renderField(sec.id, f, idx));
                    }
                });
            }

            // Cópia de um campo com novo ID.
            function makeFieldCopy(src) {
                state.fieldCounter++;
                const id = `${state.fieldCounter}`;
                const f = JSON.parse(JSON.stringify(src));
                f.id = id; // apenas o id interno é único; nome/identificador/dados ficam idênticos
                return f;
            }

            // Cópia de uma seção com novo ID.
            function makeSectionCopy(src) {
                state.sectionCounter++;
                const sid = `sec_${state.sectionCounter}`;
                const s = JSON.parse(JSON.stringify(src));
                s.id = sid; // título e demais dados ficam idênticos
                s.fields = (src.fields || []).map(f => makeFieldCopy(f));
                return s;
            }

            // Duplica um campo.
            function duplicateField(fieldId) {
                for (const sec of state.sections) {
                    const idx = sec.fields.findIndex(f => f.id === fieldId);
                    if (idx > -1) {
                        const nf = makeFieldCopy(sec.fields[idx]);
                        sec.fields.splice(idx + 1, 0, nf);
                        renderAllSections();
                        selectField(nf.id);
                        return nf;
                    }
                }
            }

            // Duplica uma seção.
            function duplicateSection(sectionId) {
                const idx = state.sections.findIndex(s => s.id === sectionId);
                if (idx < 0) return;
                const ns = makeSectionCopy(state.sections[idx]);
                state.sections.splice(idx + 1, 0, ns);
                renderAllSections();
                selectSection(ns.id);
                return ns;
            }

            // Cola o que foi copiado.
            function pasteClipboard() {
                if (!clipboard) {
                    alert('Nada copiado ainda. Selecione um campo ou seção e use Copiar (Ctrl+C).');
                    return;
                }
                if (clipboard.kind === 'field') {
                    // Lista de campos copiados (um ou vários)
                    const items = Array.isArray(clipboard.data) ? clipboard.data : [clipboard.data];

                    // Cola na seção do campo selecionado, ou na seção selecionada, ou na última
                    let targetSecId = null;
                    if (state.selectedFieldId) {
                        const owner = state.sections.find(s => s.fields.some(f => f.id === state.selectedFieldId));
                        if (owner) targetSecId = owner.id;
                    }
                    if (!targetSecId && state.selectedSectionId) targetSecId = state.selectedSectionId;
                    if (!targetSecId && state.sections.length) targetSecId = state.sections[state.sections.length - 1].id;
                    if (!targetSecId) { alert('Crie uma seção antes de colar o campo.'); return; }

                    const sec = state.sections.find(s => s.id === targetSecId);
                    let insertAt = sec.fields.findIndex(f => f.id === state.selectedFieldId);
                    const newIds = [];
                    items.forEach(src => {
                        const nf = makeFieldCopy(src);
                        newIds.push(nf.id);
                        if (insertAt > -1) { sec.fields.splice(insertAt + 1, 0, nf); insertAt++; }
                        else sec.fields.push(nf);
                    });
                    renderAllSections();
                    // seleciona todos os colados
                    state.selectedFieldIds = newIds;
                    state.selectedSectionId = null;
                    if (newIds.length === 1) selectField(newIds[0]);
                    else { newIds.forEach((id, i) => selectField(id, i > 0)); }
                } else if (clipboard.kind === 'section') {
                    const ns = makeSectionCopy(clipboard.data); // título e dados idênticos
                    state.sections.push(ns);
                    renderAllSections();
                    selectSection(ns.id);
                }
            }

            // Seleção de Componentes
            function clearSelection() {
                document.querySelectorAll('.field-wrapper').forEach(el => el.classList.remove('selected'));
                document.querySelectorAll('.section-block').forEach(el => el.classList.remove('selected'));
                state.selectedFieldId = null;
                state.selectedFieldIds = [];
                state.selectedSectionId = null;

                noSelectionPanel.style.display = 'block';
                fieldPropertiesPanel.style.display = 'none';
                sectionPropertiesPanel.style.display = 'none';
                const mp = document.getElementById('multi-properties');
                if (mp) mp.style.display = 'none';
            }

            // ── Estilos Globais ──────────────────────────────
            const documentCanvas = document.getElementById('document-canvas');

            // Aplica o estilo geral do documento.
            function applyGlobalStyles() {
                const g = state.globalStyle;
                documentCanvas.style.fontFamily = g.fontFamily;
                documentCanvas.style.color = g.fontColor || '#000000';
                documentCanvas.style.setProperty('--base-font', g.fontSize + 'px');
                documentCanvas.style.setProperty('--field-height', g.fieldHeight + 'px');
            }

            // Sincroniza os controles de estilo geral.
            function syncGlobalInputs() {
                document.getElementById('global-fontFamily').value = state.globalStyle.fontFamily;
                document.getElementById('global-fontSize').value = state.globalStyle.fontSize;
                document.getElementById('global-fontColor').value = state.globalStyle.fontColor || '#000000';
                document.getElementById('global-fieldHeight').value = state.globalStyle.fieldHeight;
                const ss = state.globalStyle.sectionStyle || {};
                document.getElementById('global-sec-fontSize').value = ss.fontSize || '14';
                document.getElementById('global-sec-bgColor').value = ss.bgColor || '#f2f2f2';
                document.getElementById('global-sec-transparentBg').checked = ss.transparentBg !== false;
                document.getElementById('global-sec-showBorders').checked = ss.showBorders !== false;
                document.getElementById('global-sec-showUnderline').checked = ss.showUnderline !== false;
            }

            document.getElementById('global-fontFamily').addEventListener('change', (e) => {
                state.globalStyle.fontFamily = e.target.value;
                applyGlobalStyles();
            });
            document.getElementById('global-fontSize').addEventListener('input', (e) => {
                state.globalStyle.fontSize = e.target.value || "12";
                applyGlobalStyles();
            });
            document.getElementById('global-fontColor').addEventListener('input', (e) => {
                state.globalStyle.fontColor = e.target.value || "#000000";
                applyGlobalStyles();
            });
            document.getElementById('global-fieldHeight').addEventListener('input', (e) => {
                state.globalStyle.fieldHeight = e.target.value || "18";
                applyGlobalStyles();
            });

            // Reaplicar a fonte base a todos os campos (sobrescreve tamanhos individuais)
            document.getElementById('apply-global-fields-btn').addEventListener('click', () => {
                const base = state.globalStyle.fontSize || "12";
                state.sections.forEach(sec => {
                    (sec.fields || []).forEach(f => { f.fontSize = base; });
                    const dropzone = document.querySelector(`.field-dropzone[data-sec-id="${sec.id}"]`);
                    if (dropzone) {
                        dropzone.innerHTML = '';
                        sec.fields.forEach((f, idx) => renderField(sec.id, f, idx));
                    }
                });
            });

            // ── Estilo global das seções ─────────────────────
            function ensureSectionStyle() {
                if (!state.globalStyle.sectionStyle) state.globalStyle.sectionStyle = {};
                return state.globalStyle.sectionStyle;
            }
            document.getElementById('global-sec-fontSize').addEventListener('input', (e) => { ensureSectionStyle().fontSize = e.target.value || '14'; });
            document.getElementById('global-sec-bgColor').addEventListener('input', (e) => { ensureSectionStyle().bgColor = e.target.value; });
            document.getElementById('global-sec-transparentBg').addEventListener('change', (e) => { ensureSectionStyle().transparentBg = e.target.checked; });
            document.getElementById('global-sec-showBorders').addEventListener('change', (e) => { ensureSectionStyle().showBorders = e.target.checked; });
            document.getElementById('global-sec-showUnderline').addEventListener('change', (e) => { ensureSectionStyle().showUnderline = e.target.checked; });

            document.getElementById('apply-global-sections-btn').addEventListener('click', () => {
                const ss = ensureSectionStyle();
                state.sections.forEach(sec => {
                    sec.fontSize = ss.fontSize || '14';
                    sec.bgColor = ss.bgColor || '#f2f2f2';
                    sec.transparentBg = ss.transparentBg !== false;
                    sec.showBorders = ss.showBorders !== false;
                    sec.showUnderline = ss.showUnderline !== false;
                });
                renderAllSections();
            });

            // IDs selecionados na ordem do documento.
            function orderSelectedFieldIds() {
                const ordered = [];
                for (const sec of state.sections)
                    for (const f of sec.fields)
                        if (state.selectedFieldIds.includes(f.id)) ordered.push(f.id);
                state.selectedFieldIds = ordered;
            }

            // Destaca a seleção.
            function setFieldSelectionVisuals() {
                document.querySelectorAll('.field-wrapper').forEach(el => {
                    el.classList.toggle('selected', state.selectedFieldIds.includes(el.dataset.id));
                });
            }

            // Seleciona um campo.
            function selectField(fieldId, additive = false) {
                // Limpa seleção de seção
                state.selectedSectionId = null;
                document.querySelectorAll('.section-block').forEach(el => el.classList.remove('selected'));

                if (additive) {
                    const i = state.selectedFieldIds.indexOf(fieldId);
                    if (i > -1) state.selectedFieldIds.splice(i, 1);
                    else state.selectedFieldIds.push(fieldId);
                } else {
                    state.selectedFieldIds = [fieldId];
                }
                orderSelectedFieldIds();
                setFieldSelectionVisuals();

                const n = state.selectedFieldIds.length;
                if (n === 0) { clearSelection(); return; }

                state.selectedFieldId = state.selectedFieldIds[n - 1];

                const multiPanel = document.getElementById('multi-properties');
                if (n > 1) {
                    noSelectionPanel.style.display = 'none';
                    fieldPropertiesPanel.style.display = 'none';
                    sectionPropertiesPanel.style.display = 'none';
                    if (multiPanel) {
                        multiPanel.style.display = 'block';
                        document.getElementById('multi-count').textContent = n;
                    }
                    return;
                }
                if (multiPanel) multiPanel.style.display = 'none';
                showFieldPanel(state.selectedFieldIds[0]);
            }

            // Mostra as propriedades do campo.
            function showFieldPanel(fieldId) {
                let fieldData = null;
                for (const sec of state.sections) {
                    fieldData = sec.fields.find(f => f.id === fieldId);
                    if (fieldData) break;
                }

                if (fieldData) {
                    noSelectionPanel.style.display = 'none';
                    fieldPropertiesPanel.style.display = 'block';

                    document.getElementById('prop-id').value = fieldData.id;
                    document.getElementById('prop-type').value = fieldData.type;
                    document.getElementById('prop-identifier').value = fieldData.identifier || fieldData.name;
                    document.getElementById('prop-label').value = fieldData.label;
                    document.getElementById('prop-url').value = fieldData.url || "";
                    document.getElementById('prop-fontSize').value = fieldData.fontSize || '12';
                    document.getElementById('prop-bold').checked = !!fieldData.bold;
                    document.getElementById('prop-italic').checked = !!fieldData.italic;
                    document.getElementById('prop-textAlign').value = fieldData.textAlign || "left";
                    document.getElementById('prop-verticalAlign').value = fieldData.verticalAlign || "top";
                    document.getElementById('prop-width').value = String(Math.min(12, Math.max(1, parseInt(fieldData.width, 10) || 12)));
                    document.getElementById('prop-marginLeft').value = String(Math.min(11, Math.max(0, parseInt(fieldData.marginLeft, 10) || 0)));

                    // Toggle visibility
                    if (fieldData.type === 'IMAGE') {
                        document.getElementById('group-identifier').style.display = 'none';
                        document.getElementById('group-url').style.display = 'block';
                        document.getElementById('group-fontSize').style.display = 'none';
                        document.getElementById('group-textStyle').style.display = 'none';
                    } else if (fieldData.type === 'LABEL') {
                        document.getElementById('group-identifier').style.display = 'none';
                        document.getElementById('group-url').style.display = 'none';
                        document.getElementById('group-fontSize').style.display = 'block';
                        document.getElementById('group-textStyle').style.display = 'flex';
                    } else {
                        document.getElementById('group-identifier').style.display = 'block';
                        document.getElementById('group-url').style.display = 'none';
                        document.getElementById('group-fontSize').style.display = 'block';
                        document.getElementById('group-textStyle').style.display = 'none';
                    }
                }
            }

            // Seleciona uma seção.
            function selectSection(sectionId) {
                clearSelection();
                state.selectedSectionId = sectionId;

                const secEl = document.querySelector(`.section-block[data-id="${sectionId}"]`);
                if (secEl) secEl.classList.add('selected');

                const section = state.sections.find(s => s.id === sectionId);

                if (section) {
                    noSelectionPanel.style.display = 'none';
                    sectionPropertiesPanel.style.display = 'block';

                    document.getElementById('sec-prop-id').value = section.id;
                    document.getElementById('sec-prop-title').value = section.title;
                    document.getElementById('sec-prop-fontSize').value = section.fontSize || '14';
                    document.getElementById('sec-prop-bgColor').value = section.bgColor || '#f2f2f2';
                    document.getElementById('sec-prop-textColor').value = section.textColor || '#000000';
                    document.getElementById('sec-prop-showBorders').checked = section.showBorders !== false;
                    document.getElementById('sec-prop-transparentBg').checked = section.transparentBg !== false;
                    document.getElementById('sec-prop-showUnderline').checked = section.showUnderline !== false;
                    document.getElementById('sec-prop-showTitle').checked = section.showTitle !== false;
                }
            }

            document.getElementById('document-canvas').addEventListener('click', clearSelection);

            // Atualização em Tempo Real (Campos)
            const updateFieldProperty = () => {
                const id = document.getElementById('prop-id').value;
                if (!id) return;

                const identifier = document.getElementById('prop-identifier').value;
                const label = document.getElementById('prop-label').value;
                const url = document.getElementById('prop-url').value;
                const fontSize = document.getElementById('prop-fontSize').value;
                const bold = document.getElementById('prop-bold').checked;
                const italic = document.getElementById('prop-italic').checked;
                const textAlign = document.getElementById('prop-textAlign').value;
                const verticalAlign = document.getElementById('prop-verticalAlign').value;
                const width = document.getElementById('prop-width').value;
                const marginLeft = document.getElementById('prop-marginLeft').value;

                let sectionId = null;
                let field = null;
                for (const sec of state.sections) {
                    field = sec.fields.find(f => f.id === id);
                    if (field) {
                        sectionId = sec.id;
                        break;
                    }
                }

                if (sectionId && field) {
                    field.identifier = identifier;
                    field.label = label;
                    field.url = url;
                    field.fontSize = fontSize;
                    field.bold = bold;
                    field.italic = italic;
                    field.textAlign = textAlign;
                    field.verticalAlign = verticalAlign;
                    field.width = width;
                    field.marginLeft = marginLeft;

                    // Re-render
                    const dropzone = document.querySelector(`.field-dropzone[data-sec-id="${sectionId}"]`);
                    dropzone.innerHTML = '';
                    const section = state.sections.find(s => s.id === sectionId);
                    section.fields.forEach((f, idx) => renderField(sectionId, f, idx));
                    const fieldEl = document.querySelector(`.field-wrapper[data-id="${id}"]`);
                    if (fieldEl) fieldEl.classList.add('selected');
                }
            };

            ['prop-identifier', 'prop-label', 'prop-url', 'prop-fontSize', 'prop-bold', 'prop-italic', 'prop-textAlign', 'prop-verticalAlign', 'prop-width', 'prop-marginLeft'].forEach(prop => {
                const el = document.getElementById(prop);
                if (el) {
                    const eventType = (prop === 'prop-bold' || prop === 'prop-italic' || prop.includes('Align') || prop === 'prop-width' || prop === 'prop-marginLeft') ? 'change' : 'input';
                    el.addEventListener(eventType, updateFieldProperty);
                }
            });

            // Atualização em Tempo Real (Seções)
            document.getElementById('sec-prop-title').addEventListener('input', (e) => {
                const id = document.getElementById('sec-prop-id').value;
                if (!id) return;

                const section = state.sections.find(s => s.id === id);
                if (section) {
                    section.title = e.target.value;
                    const titleEl = document.querySelector(`.section-title[data-sec-id="${id}"]`);
                    if (titleEl) titleEl.textContent = section.title;
                }
            });

            document.getElementById('sec-prop-fontSize').addEventListener('input', (e) => {
                const id = document.getElementById('sec-prop-id').value;
                if (!id) return;

                const section = state.sections.find(s => s.id === id);
                if (section) {
                    section.fontSize = e.target.value;
                    const titleEl = document.querySelector(`.section-title[data-sec-id="${id}"]`);
                    if (titleEl) titleEl.style.fontSize = section.fontSize + 'px';
                }
            });

            document.getElementById('sec-prop-bgColor').addEventListener('input', (e) => {
                const id = document.getElementById('sec-prop-id').value;
                if (!id) return;

                const section = state.sections.find(s => s.id === id);
                if (section) {
                    section.bgColor = e.target.value;
                    const titleEl = document.querySelector(`.section-title[data-sec-id="${id}"]`);
                    if (titleEl) titleEl.style.backgroundColor = section.bgColor;
                }
            });

            document.getElementById('sec-prop-showBorders').addEventListener('change', (e) => {
                const id = document.getElementById('sec-prop-id').value;
                if (!id) return;

                const section = state.sections.find(s => s.id === id);
                if (section) {
                    section.showBorders = e.target.checked;
                    const blockEl = document.querySelector(`.section-block[data-id="${id}"]`);
                    if (blockEl) {
                        const table = blockEl.querySelector('.section-table');
                        const dz = blockEl.querySelector('.field-dropzone');
                        const titleEl = blockEl.querySelector('.section-title');
                        if (section.showBorders) {
                            table.style.borderColor = '';
                            dz.style.borderColor = '';
                            if (titleEl) titleEl.style.border = '';
                        } else {
                            table.style.borderColor = 'transparent';
                            dz.style.borderColor = 'transparent';
                            if (titleEl) titleEl.style.border = 'none';
                        }
                    }
                }
            });

            document.getElementById('sec-prop-textColor').addEventListener('input', (e) => {
                const id = document.getElementById('sec-prop-id').value;
                if (!id) return;

                const section = state.sections.find(s => s.id === id);
                if (section) {
                    section.textColor = e.target.value;
                    const titleEl = document.querySelector(`.section-title[data-sec-id="${id}"]`);
                    if (titleEl) titleEl.style.color = section.textColor;
                }
            });

            document.getElementById('sec-prop-transparentBg').addEventListener('change', (e) => {
                const id = document.getElementById('sec-prop-id').value;
                if (!id) return;

                const section = state.sections.find(s => s.id === id);
                if (section) {
                    section.transparentBg = e.target.checked;
                    const titleEl = document.querySelector(`.section-title[data-sec-id="${id}"]`);
                    if (titleEl) {
                        titleEl.style.backgroundColor = section.transparentBg ? 'transparent' : section.bgColor;
                    }
                }
            });

            document.getElementById('sec-prop-showTitle').addEventListener('change', (e) => {
                const id = document.getElementById('sec-prop-id').value;
                if (!id) return;

                const section = state.sections.find(s => s.id === id);
                if (section) {
                    section.showTitle = e.target.checked;
                    const titleEl = document.querySelector(`.section-title[data-sec-id="${id}"]`);
                    if (titleEl) titleEl.style.display = section.showTitle === false ? 'none' : '';
                }
            });

            document.getElementById('sec-prop-showUnderline').addEventListener('change', (e) => {
                const id = document.getElementById('sec-prop-id').value;
                if (!id) return;

                const section = state.sections.find(s => s.id === id);
                if (section) {
                    section.showUnderline = e.target.checked;
                    const titleEl = document.querySelector(`.section-title[data-sec-id="${id}"]`);
                    if (titleEl) {
                        titleEl.style.borderBottom = section.showUnderline ? '2px solid #000' : 'none';
                    }
                }
            });


            // Remover Componentes
            document.getElementById('remove-field-btn').addEventListener('click', () => {
                const id = document.getElementById('prop-id').value;

                for (const sec of state.sections) {
                    const index = sec.fields.findIndex(f => f.id === id);
                    if (index !== -1) {
                        sec.fields.splice(index, 1);
                        const el = document.querySelector(`.field-wrapper[data-id="${id}"]`);
                        if (el) el.remove();
                        break;
                    }
                }
                clearSelection();
            });

            document.getElementById('remove-sec-btn').addEventListener('click', () => {
                const id = document.getElementById('sec-prop-id').value;

                const index = state.sections.findIndex(s => s.id === id);
                if (index !== -1) {
                    state.sections.splice(index, 1);
                    const el = document.querySelector(`.section-block[data-id="${id}"]`);
                    if (el) el.remove();
                }
                clearSelection();
            });

            // ── Botões de Copiar / Duplicar / Colar ──────────
            function copySelectedField() {
                // Copia todos os campos selecionados (um ou vários), em ordem do documento
                const ids = state.selectedFieldIds.length ? state.selectedFieldIds : (state.selectedFieldId ? [state.selectedFieldId] : []);
                const arr = [];
                for (const sec of state.sections)
                    for (const f of sec.fields)
                        if (ids.includes(f.id)) arr.push(JSON.parse(JSON.stringify(f)));
                if (!arr.length) return false;
                clipboard = { kind: 'field', data: arr };
                return true;
            }
            // Copia a seção selecionada.
            function copySelectedSection() {
                const id = document.getElementById('sec-prop-id').value || state.selectedSectionId;
                const s = state.sections.find(s => s.id === id);
                if (s) { clipboard = { kind: 'section', data: JSON.parse(JSON.stringify(s)) }; return true; }
                return false;
            }
            // Duplica os campos selecionados.
            function duplicateSelectedFields() {
                const ids = [...state.selectedFieldIds];
                if (!ids.length) return;
                const newIds = [];
                // para cada seção, insere cópias logo após o último campo selecionado daquela seção
                state.sections.forEach(sec => {
                    const selectedInSec = sec.fields.filter(f => ids.includes(f.id));
                    if (!selectedInSec.length) return;
                    const lastIdx = sec.fields.findIndex(f => f.id === selectedInSec[selectedInSec.length - 1].id);
                    const copies = selectedInSec.map(f => makeFieldCopy(f));
                    sec.fields.splice(lastIdx + 1, 0, ...copies);
                    copies.forEach(c => newIds.push(c.id));
                });
                renderAllSections();
                state.selectedFieldIds = newIds;
                if (newIds.length === 1) selectField(newIds[0]);
                else newIds.forEach((id, i) => selectField(id, i > 0));
            }
            // Remove os campos selecionados.
            function removeSelectedFields() {
                const ids = new Set(state.selectedFieldIds);
                if (!ids.size) return;
                state.sections.forEach(sec => { sec.fields = sec.fields.filter(f => !ids.has(f.id)); });
                renderAllSections();
                clearSelection();
            }

            document.getElementById('duplicate-field-btn').addEventListener('click', () => {
                const id = document.getElementById('prop-id').value;
                if (id) duplicateField(id);
            });
            document.getElementById('copy-field-btn').addEventListener('click', () => {
                if (copySelectedField()) {
                    const btn = document.getElementById('copy-field-btn');
                    const t = btn.textContent; btn.textContent = '✓ Copiado'; setTimeout(() => btn.textContent = t, 1200);
                }
            });
            document.getElementById('multi-duplicate-btn').addEventListener('click', duplicateSelectedFields);
            document.getElementById('multi-copy-btn').addEventListener('click', () => {
                if (copySelectedField()) {
                    const btn = document.getElementById('multi-copy-btn');
                    const t = btn.textContent; btn.textContent = '✓ Copiado'; setTimeout(() => btn.textContent = t, 1200);
                }
            });
            document.getElementById('multi-remove-btn').addEventListener('click', removeSelectedFields);
            document.getElementById('duplicate-sec-btn').addEventListener('click', () => {
                const id = document.getElementById('sec-prop-id').value;
                if (id) duplicateSection(id);
            });
            document.getElementById('copy-sec-btn').addEventListener('click', () => {
                if (copySelectedSection()) {
                    const btn = document.getElementById('copy-sec-btn');
                    const t = btn.textContent; btn.textContent = '✓ Copiado'; setTimeout(() => btn.textContent = t, 1200);
                }
            });
            document.getElementById('paste-global-btn').addEventListener('click', pasteClipboard);

            // Atalhos de teclado: Ctrl+C copia, Ctrl+V cola, Ctrl+D duplica
            document.addEventListener('keydown', (e) => {
                const tag = (e.target.tagName || '').toUpperCase();
                const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable;
                if (!(e.ctrlKey || e.metaKey)) return;
                const key = e.key.toLowerCase();

                if (key === 'c' && !typing) {
                    if (state.selectedFieldIds.length && copySelectedField()) e.preventDefault();
                    else if (state.selectedSectionId && copySelectedSection()) e.preventDefault();
                } else if (key === 'v' && !typing) {
                    if (clipboard) { e.preventDefault(); pasteClipboard(); }
                } else if (key === 'd' && !typing) {
                    if (state.selectedFieldIds.length > 1) { e.preventDefault(); duplicateSelectedFields(); }
                    else if (state.selectedFieldId) { e.preventDefault(); duplicateField(state.selectedFieldId); }
                    else if (state.selectedSectionId) { e.preventDefault(); duplicateSection(state.selectedSectionId); }
                }
            });

            // Exportar HTML (Agora totalmente Client-Side para performance e portabilidade)
            function generateExportHTML(data) {
                const g = data.globalStyle || { fontFamily: "Arial, sans-serif", fontSize: "12", fieldHeight: "18" };
                const corTexto = g.fontColor || '#000000';
                let html = '';
                // Container Principal
                html += `<div style="font-family: ${g.fontFamily}; font-size: ${g.fontSize}px; color: ${corTexto}; width: 100%;">`;

                // Seções
                (data.sections || []).forEach(sec => {
                    const secTitle = sec.title || "SEÇÃO";
                    const secFs = sec.fontSize || "14";
                    const secBg = sec.transparentBg === false ? (sec.bgColor || "#f2f2f2") : 'transparent';
                    const secTxt = sec.textColor || "#000000";
                    const showBorders = sec.showBorders !== false;
                    const showUnderline = sec.showUnderline !== false;

                    let titleStyle = `font-family: ${g.fontFamily}; text-align: center; background-color: ${secBg}; color: ${secTxt}; font-weight: bold; padding: 6px; margin: 10px 0 5px 0; font-size: ${secFs}px; text-transform: uppercase; letter-spacing: 0.5px;`;

                    if (!showBorders) {
                        titleStyle += " border: none;";
                    } else {
                        titleStyle += " border: 1px solid #ccc;";
                        if (showUnderline) {
                            titleStyle += " border-bottom: 2px solid #000;";
                        } else {
                            titleStyle += " border-bottom: 1px solid #ccc;";
                        }
                    }

                    if (sec.showTitle !== false) {
                        html += `<div style="${titleStyle}">${secTitle}</div>`;
                    }
                    const borderStyle = showBorders ? 'border: 1px solid #ccc;' : 'border: none;';
                    html += `<table style="width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 10px; ${borderStyle}"><tbody>`;

                    let currentColspan = 0;
                    (sec.fields || []).forEach((field, fIdx) => {
                        // grade bootstrap 1..12 → colspan na tabela de 60 colunas
                        const w = Math.min(12, Math.max(1, parseInt(field.width, 10) || 12));
                        const col = w * 5;

                        const widthPct = Math.round((col / 60) * 100);

                        if (currentColspan === 0) {
                            html += '<tr>';
                        } else if (currentColspan + col > 60) {
                            html += '</tr><tr>';
                            currentColspan = 0;
                        }

                        const f_id = field.id || "";
                        const f_name = field.name || "Campo";
                        const f_type = field.type || "TEXTBOX";
                        const f_label = (field.label && field.label.trim()) ? field.label : "";
                        const f_fontSize = field.fontSize || "12";
                        const f_identifier = field.identifier;
                        const f_textAlign = field.textAlign || "left";
                        const f_verticalAlign = field.verticalAlign || "top";

                        let placeholder = f_identifier;
                        if (!placeholder) {
                            const secClean = secTitle.replace(/\s+/g, '').toUpperCase();
                            const nameClean = f_name.replace(/\s+/g, '').toUpperCase();
                            placeholder = `{${secClean}/${nameClean}:(${f_type})(ID${f_id})}`;
                        } else {
                            if (!placeholder.startsWith('{')) placeholder = `{${placeholder}}`;
                        }

                        const cellBorderStyle = (sec.showBorders !== false) ? 'border: 0.5px solid #eee;' : 'border: none;';
                        const mlCols = Math.min(11, Math.max(0, parseInt(field.marginLeft, 10) || 0));
                        const f_marginLeft = mlCols ? `padding-left: ${(mlCols / 12 * 100).toFixed(2)}%;` : '';
                        html += `<td colspan="${col}" style="padding: 4px 5px; vertical-align: ${f_verticalAlign}; text-align: ${f_textAlign}; width: ${widthPct}%; ${cellBorderStyle} ${f_marginLeft}">`;

                        if (f_type === "LABEL") {
                            const fw = field.bold ? 'bold' : 'normal';
                            const fs = field.italic ? 'italic' : 'normal';
                            html += `<span style="font-family: ${g.fontFamily}; font-size: ${f_fontSize}px; color: ${corTexto}; line-height: 1.2; font-weight: ${fw}; font-style: ${fs};">${f_label}</span>`;
                        } else if (f_type === "TEXTAREA") {
                            if (f_label) html += `<label style="font-family: ${g.fontFamily}; font-size: ${f_fontSize}px; display: block; color: ${corTexto}; margin-bottom: 2px; font-weight: bold;">${f_label}</label>`;
                            html += `<div style="font-family: ${g.fontFamily}; min-height: ${Math.max(40, (parseInt(g.fieldHeight) || 18) * 2)}px; color: ${corTexto}; background: transparent; padding: 2px;">${placeholder}</div>`;
                        } else if (f_type === "IMAGE") {
                            const f_url = field.url || "";
                            if (f_label) html += `<label style="font-family: ${g.fontFamily}; font-size: 10px; display: block; color: #999; margin-bottom: 2px; font-style: italic; font-weight: bold;">${f_label}</label>`;
                            html += `<div style="text-align: center; padding: 5px; border: 1px dashed #ddd;"><img src="${f_url}" style="max-width: 100%; max-height: 200px; display: inline-block;" alt="Img"></div>`;
                        } else {
                            if (f_label) html += `<label style="font-family: ${g.fontFamily}; font-size: ${f_fontSize}px; display: block; color: ${corTexto}; margin-bottom: 2px; font-weight: bold;">${f_label}</label>`;
                            html += `<div style="font-family: ${g.fontFamily}; min-height: ${g.fieldHeight}px; color: ${corTexto}; background: transparent; padding: 1px 3px;">${placeholder}</div>`;
                        }

                        html += '</td>';

                        currentColspan += col;

                        if (fIdx === sec.fields.length - 1 || currentColspan >= 60) {
                            html += '</tr>';
                            currentColspan = 0;
                        }
                    });

                    html += '</tbody></table>';
                });

                html += '</div>';
                return html;
            }



            // Inicialização
            applyGlobalStyles();
            syncGlobalInputs();
            setTimeout(() => {
                if (state.sections.length === 0) {
                    addSection("SEÇÃO 1");
                }
            }, 100);

            // Atalhos de Teclado
            // ── PONTE COM O ALERTA ──────────────────────────────────────────
            // O editor é usado para montar o corpo da mensagem do alerta:
            //  · a barra de campos é alimentada com as TAGS do fluxo (ACTO)
            //  · um corpo já existente é reimportado para edição visual
            //  · o HTML resultante volta para o alerta

            let camposFluxo = [];        // todos os campos do fluxo (tags do ACTO)
            const paletaAberta = new Map(); // acordeões abertos (etapa ou "etapa › sub")

            const escAttr = v => String(v == null ? '' : v)
                .replace(/&/g, '&amp;').replace(/"/g, '&quot;')
                .replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const semAcento = v => String(v || '')
                .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

            // Desenha a paleta de campos do fluxo.
            function renderPaletaCampos(campos) {
                camposFluxo = campos || [];
                const busca = document.getElementById('campos-busca');
                if (busca && !busca.dataset.lig) {
                    busca.dataset.lig = '1';
                    busca.addEventListener('input', () => filtrarPaletaCampos());
                }
                filtrarPaletaCampos();
            }

            // Filtra a paleta.
            function filtrarPaletaCampos() {
                const lista = document.getElementById('component-list');
                const info = document.getElementById('campos-info');
                if (!lista) return;

                const buscaEl = document.getElementById('campos-busca');
                const q = semAcento(buscaEl ? buscaEl.value : '');
                const achados = camposFluxo.filter(c =>
                    !q || semAcento(c.rotulo).includes(q) || semAcento(c.origem).includes(q)
                    || semAcento(c.sub).includes(q) || semAcento(c.tag).includes(q));

                if (info) {
                    info.textContent = camposFluxo.length
                        ? `${achados.length} de ${camposFluxo.length} campo(s)`
                        : '';
                }
                if (!camposFluxo.length) {
                    lista.innerHTML = '<div class="campos-vazio">Nenhum campo no fluxo.</div>';
                    return;
                }
                if (!achados.length) {
                    lista.innerHTML = '<div class="campos-vazio">Nenhum campo encontrado.</div>';
                    return;
                }

                // Acordeão por etapa; dentro dela, os campos soltos primeiro e um
                // acordeão aninhado por subformulário. Ordem = a em que aparecem.
                // Estado aberto/fechado sobrevive ao re-render (busca) via
                // `paletaAberta`; com busca ativa tudo abre, senão o achado
                // ficaria escondido.
                const grupos = new Map();
                achados.forEach(c => {
                    const g = c.origem || '(sem etapa)';
                    if (!grupos.has(g)) grupos.set(g, { soltos: [], subs: new Map() });
                    const grp = grupos.get(g);
                    if (c.sub) {
                        if (!grp.subs.has(c.sub)) grp.subs.set(c.sub, []);
                        grp.subs.get(c.sub).push(c);
                    } else grp.soltos.push(c);
                });

                // HTML de um item da paleta.
                const item = c => {
                    const i = camposFluxo.indexOf(c);
                    return `
                    <div class="component-item" data-type="TAG" data-idx="${i}"
                         data-tag="${escAttr(c.tag)}" data-rotulo="${escAttr(c.rotulo)}"
                         title="${escAttr(c.tag)}">${escAttr(c.rotulo)}</div>`;
                };
                // etapa única já abre; com várias, começam fechadas (o usuário abre a que quer)
                const aberto = (chave, padrao) => q ? true : (paletaAberta.has(chave) ? paletaAberta.get(chave) : padrao);

                let html = '';
                grupos.forEach((grp, grupo) => {
                    const total = grp.soltos.length + [...grp.subs.values()].reduce((n, a) => n + a.length, 0);
                    html += `<details class="campos-etapa" data-chave="${escAttr(grupo)}"${aberto(grupo, grupos.size === 1) ? ' open' : ''}>
                    <summary><span class="campos-etapa-nome">${escAttr(grupo)}</span><span class="campos-qtd">${total}</span></summary>
                    <div class="campos-etapa-body">`;
                    grp.soltos.forEach(c => { html += item(c); });
                    grp.subs.forEach((itens, sub) => {
                        const chave = grupo + ' \u203a ' + sub;
                        html += `<details class="campos-sub" data-chave="${escAttr(chave)}"${aberto(chave, false) ? ' open' : ''}>
                        <summary><span class="campos-etapa-nome">▦ ${escAttr(sub)}</span><span class="campos-qtd">${itens.length}</span></summary>
                        <div class="campos-etapa-body">`;
                        itens.forEach(c => { html += item(c); });
                        html += '</div></details>';
                    });
                    html += '</div></details>';
                });
                lista.innerHTML = html;
                ligarSortablesPaleta();
            }

            // memória de qual acordeão está aberto (chave = etapa ou "etapa › sub")
            document.getElementById('component-list').addEventListener('toggle', (ev) => {
                const d = ev.target;
                if (!d || !d.dataset || d.dataset.chave == null) return;
                // com busca ativa tudo é forçado aberto (e o próprio render dispara
                // `toggle` nos <details open>) — isso não é escolha do usuário
                const busca = document.getElementById('campos-busca');
                if (busca && busca.value.trim()) return;
                paletaAberta.set(d.dataset.chave, d.open);
            }, true);

            // clicar insere na seção selecionada (ou na última; sem seção, cria uma)
            document.getElementById('component-list').addEventListener('click', (ev) => {
                const item = ev.target.closest('.component-item');
                if (!item || !item.dataset.tag) return;
                addFieldToSection(secaoAlvo().id, 'TAG', undefined,
                    { tag: item.dataset.tag, rotulo: item.dataset.rotulo });
            });

            // colspan (tabela de 60 colunas) → largura na grade bootstrap 1..12
            function larguraDeColspan(col) {
                return String(Math.min(12, Math.max(1, Math.round(col / 5))));
            }

            // ── CONTROLES GENÉRICOS, SALVAR/CARREGAR, VER HTML, IA (paridade com o Designer) ──
            function secaoAlvo() {
                if (!state.sections.length) addSection('MENSAGEM');
                return state.sections.find(s2 => s2.id === state.selectedSectionId)
                    || state.sections[state.sections.length - 1];
            }
            document.getElementById('controles-list').addEventListener('click', (ev) => {
                const item = ev.target.closest('.component-item');
                if (!item || !item.dataset.type) return;
                addFieldToSection(secaoAlvo().id, item.dataset.type, undefined);
            });

            const ED_TIPOS = ['TEXTBOX', 'TEXTAREA', 'LABEL', 'IMAGE'];
            // largura em % (Designer) ou em colunas (1..12) → colunas
            function larguraParaColunas(w) {
                const n = parseInt(String(w == null ? '' : w).replace('%', ''), 10);
                if (!n) return '12';
                if (n <= 12) return String(Math.max(1, n));
                return String(Math.min(12, Math.max(1, Math.round(n / 100 * 12))));
            }
            // Converte o documento em JSON.
            function serializarLayout() {
                return {
                    versao: 1,
                    globalStyle: JSON.parse(JSON.stringify(state.globalStyle)),
                    sections: state.sections.map(s => ({
                        title: s.title, showTitle: s.showTitle !== false,
                        transparentBg: s.transparentBg !== false, showBorders: s.showBorders !== false,
                        showUnderline: s.showUnderline !== false, fontSize: s.fontSize,
                        bgColor: s.bgColor, textColor: s.textColor,
                        fields: (s.fields || []).map(f => ({
                            type: f.type, label: f.label, identifier: f.identifier, name: f.name,
                            width: f.width, fontSize: f.fontSize, bold: !!f.bold, italic: !!f.italic,
                            textAlign: f.textAlign, verticalAlign: f.verticalAlign, marginLeft: f.marginLeft, url: f.url || ''
                        }))
                    }))
                };
            }
            // Aplica um layout (JSON salvo ou resposta da IA). Valida a forma antes de
            // tocar no estado: entrada humana/IA não pode zerar o trabalho em silêncio.
            function aplicarLayout(data, substituir) {
                if (!data || !Array.isArray(data.sections)) throw new Error('O conteúdo não tem a lista "sections" — não é um layout deste editor.');
                if (substituir && !data.sections.length) throw new Error('O layout está vazio; o atual foi mantido.');
                if (data.globalStyle && typeof data.globalStyle === 'object') {
                    const g = data.globalStyle;
                    if (g.fontFamily) state.globalStyle.fontFamily = String(g.fontFamily);
                    if (g.fontSize) state.globalStyle.fontSize = String(g.fontSize);
                    if (g.fieldHeight) state.globalStyle.fieldHeight = String(g.fieldHeight);
                    if (g.fontColor) state.globalStyle.fontColor = String(g.fontColor);
                    if (g.sectionStyle && typeof g.sectionStyle === 'object') state.globalStyle.sectionStyle = { ...(state.globalStyle.sectionStyle || {}), ...g.sectionStyle };
                }
                if (substituir) state.sections = [];
                const ss = state.globalStyle.sectionStyle || {};
                data.sections.forEach(sec => {
                    state.sectionCounter++;
                    const nova = {
                        id: `sec-${state.sectionCounter}`,
                        title: esc(String(sec.title || 'SEÇÃO')),
                        showTitle: sec.showTitle !== false,
                        fontSize: String(sec.fontSize || ss.fontSize || '14'),
                        bgColor: /^#[0-9a-fA-F]{3,8}$/.test(sec.bgColor || '') ? sec.bgColor : (ss.bgColor || '#f2f2f2'),
                        textColor: /^#[0-9a-fA-F]{3,8}$/.test(sec.textColor || '') ? sec.textColor : undefined,
                        transparentBg: sec.transparentBg !== false,
                        showBorders: sec.showBorders !== false,
                        showUnderline: sec.showUnderline !== false,
                        fields: []
                    };
                    (sec.fields || []).forEach(f => {
                        state.fieldCounter++;
                        const fid = String(state.fieldCounter);
                        let type = String(f.type || 'TEXTBOX').toUpperCase();
                        if (!ED_TIPOS.includes(type)) type = 'TEXTBOX';
                        const ident = esc((f.identifier != null ? String(f.identifier) : '').trim());
                        nova.fields.push({
                            id: fid,
                            name: String(f.name || ident || `Campo_${fid}`),
                            identifier: type === 'LABEL' || type === 'IMAGE' ? '' : (ident || `CAMPO_${fid}`),
                            type,
                            label: f.label == null ? '' : esc(String(f.label)),
                            url: type === 'IMAGE' ? esc(String(f.url || '')) : '',
                            width: larguraParaColunas(f.width),
                            fontSize: String(f.fontSize || state.globalStyle.fontSize || '12'),
                            bold: !!f.bold, italic: !!f.italic,
                            textAlign: ['left', 'center', 'right'].includes(f.textAlign) ? f.textAlign : 'left',
                            verticalAlign: ['top', 'middle', 'bottom'].includes(f.verticalAlign) ? f.verticalAlign : 'top',
                            marginLeft: String(parseInt(f.marginLeft, 10) || 0)
                        });
                    });
                    state.sections.push(nova);
                });
                renderAllSections();
                applyGlobalStyles();
                syncGlobalInputs();
                clearSelection();
            }

            document.getElementById('ed-salvar-btn').addEventListener('click', () => {
                const blob = new Blob([JSON.stringify(serializarLayout(), null, 2)], { type: 'application/json' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'corpo-alerta-' + new Date().toISOString().slice(0, 10) + '.json';
                document.body.appendChild(a); a.click(); a.remove();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            });
            document.getElementById('ed-carregar-btn').addEventListener('click', () => document.getElementById('ed-load-file').click());
            document.getElementById('ed-load-file').addEventListener('change', async (e) => {
                const f = e.target.files && e.target.files[0];
                e.target.value = '';
                if (!f) return;
                try {
                    const data = JSON.parse(await f.text());
                    if (state.sections.length) {
                        const ok = await confirmarAsync('Carregar "' + f.name + '" substitui o layout atual.\n\nDeseja continuar?', 'Carregar layout');
                        if (!ok) return;
                    }
                    aplicarLayout(data, true);
                } catch (err) {
                    await confirmarAsync('Não foi possível carregar o arquivo: ' + (err.message || err) + '\n\nO layout atual foi mantido.', 'Carregar layout');
                }
            });
            document.getElementById('ed-html-btn').addEventListener('click', () => {
                document.getElementById('edHtmlOut').value = generateExportHTML(state);
                document.getElementById('edHtmlStatus').textContent = '';
                document.getElementById('edHtmlModal').classList.add('on');
            });
            window.edCopiarHtml = async function () {
                const ta = document.getElementById('edHtmlOut');
                const st = document.getElementById('edHtmlStatus');
                try {
                    await navigator.clipboard.writeText(ta.value);
                    st.textContent = 'HTML copiado.';
                } catch (_) {
                    ta.select();
                    st.textContent = 'Selecionado — use Ctrl+C para copiar.';
                }
            };
            document.getElementById('ed-ajuda-btn').addEventListener('click', () => document.getElementById('edAjudaModal').classList.add('on'));
            // Quem gera o corpo é a Ísis. Em /implantacao ela é o Copilot da Eicon
            // (conta do usuário, não a chave do Painel Administrativo) — por isso
            // o pré-requisito é estar conectado no painel dela. Em /ia a Ísis usa
            // a IA do Painel Administrativo (copChamarModelo), e basta ela estar
            // configurada.
            const isisPronta = () => typeof cop === 'object' && !!cop && typeof copChamarModelo === 'function'
                && (!!cop.conectado || (SIGA_MODULO === 'ia' && !!aiConfig.configurada));
            const ISIS_DESCONECTADA = copMsgDesconectada();
            document.getElementById('ed-ia-btn').addEventListener('click', () => {
                const st = document.getElementById('edIaStatus');
                st.style.color = '';
                const pronta = isisPronta();
                st.textContent = pronta ? '' : ISIS_DESCONECTADA;
                document.getElementById('edIaConectarBtn').style.display = pronta ? 'none' : '';
                document.getElementById('edIaGerarBtn').disabled = !pronta;
                document.getElementById('edIaUsarAtual').disabled = !state.sections.length;
                document.getElementById('edIaModal').classList.add('on');
            });

            // Instruções da IA para montar o corpo.
            function edIaPromptSistema() {
                return [
                    'Você monta um conteúdo HTML de um fluxo da plataforma ACTO: corpo de mensagem de alerta (e-mail/notificação), caixa de texto do PDF da etapa ou conteúdo do campo Consumos.',
                    'Responda APENAS com um objeto JSON válido, sem texto antes ou depois e sem cercas de código.',
                    'Esquema: {"sections":[{"title":string,"showTitle":boolean,"transparentBg":boolean,"showBorders":boolean,"fields":[{"type":"TEXTBOX"|"TEXTAREA"|"LABEL"|"IMAGE","label":string,"identifier":string,"width":1-12,"bold":boolean,"italic":boolean,"textAlign":"left"|"center"|"right","url":string}]}]}',
                    'LABEL é texto fixo (saudação, explicação, despedida): o texto vai em "label" e "identifier" fica vazio.',
                    'TEXTBOX/TEXTAREA mostram um rótulo ("label") e o valor de um campo do fluxo: "identifier" deve ser EXATAMENTE uma das tags listadas abaixo, copiada literalmente, com as chaves. Nunca invente tag.',
                    'IMAGE só quando o pedido citar imagem/logotipo; "url" é o endereço.',
                    '"width" é em colunas de uma grade de 12 (12 = linha inteira; campos lado a lado somam 12).',
                    'Use títulos de seção curtos em MAIÚSCULAS. Gere JSON compacto e inclua só as propriedades necessárias.'
                ].join('\n');
            }
            window.edIaGerar = async function () {
                const st = document.getElementById('edIaStatus');
                const btn = document.getElementById('edIaGerarBtn');
                const pedido = document.getElementById('edIaPrompt').value.trim();
                st.style.color = '';
                if (!isisPronta()) {
                    st.style.color = 'var(--danger)';
                    st.textContent = ISIS_DESCONECTADA;
                    document.getElementById('edIaConectarBtn').style.display = '';
                    return;
                }
                if (!pedido) { st.style.color = 'var(--danger)'; st.textContent = 'Descreva o que a mensagem deve dizer.'; return; }
                const usarAtual = document.getElementById('edIaUsarAtual').checked && state.sections.length > 0;
                const substituir = document.getElementById('edIaSubstituir').checked;
                let u = 'PEDIDO:\n' + pedido;
                let layoutTxt = '';
                if (usarAtual) layoutTxt = '\n\nLAYOUT ATUAL (use como base e ajuste conforme o pedido):\n' + JSON.stringify(serializarLayout().sections);
                const rodape = '\n\nGere o JSON seguindo exatamente o esquema.';
                // Na Groq o minuto (TPM) cobre entrada + saída: a lista de tags
                // é a parte elástica do pedido e é cortada para caber.
                const orc = Number(aiConfig.orcamentoEntrada);
                let restante = orc > 0
                    ? orc - iaEstimarTokens(edIaPromptSistema() + u + layoutTxt + rodape) - 200
                    : Infinity;
                if (restante < 0) {
                    st.style.color = 'var(--danger)';
                    st.textContent = 'O pedido e o layout atual são grandes demais para o limite da IA configurada. Desmarque "usar o layout atual" ou encurte o pedido.';
                    return;
                }
                let cortadas = 0;
                if (camposFluxo.length) {
                    const linhas = [];
                    for (const c of camposFluxo.slice(0, 400)) {
                        const l = `${c.rotulo} | ${c.origem}${c.sub ? ' / ' + c.sub : ''} | ${c.tag}`;
                        restante -= iaEstimarTokens(l + '\n');
                        if (restante < 0) break;
                        linhas.push(l);
                    }
                    cortadas = Math.min(camposFluxo.length, 400) - linhas.length;
                    u += '\n\nTAGS DISPONÍVEIS (uma por linha: rótulo | etapa | tag):\n' + linhas.join('\n');
                } else {
                    u += '\n\nNÃO há tags disponíveis: use apenas LABEL.';
                }
                u += layoutTxt + rodape;
                btn.disabled = true;
                st.textContent = cortadas > 0
                    ? `A Ísis está montando o layout... (${cortadas} tags ficaram de fora por limite da IA)`
                    : 'A Ísis está montando o layout...';
                try {
                    // Mesmo transporte do painel da Ísis (streaming via hub → GHE),
                    // com o modelo que o usuário escolheu lá.
                    const r = await copChamarModelo({
                        model: cop.modelo,
                        messages: [
                            { role: 'system', content: edIaPromptSistema() },
                            { role: 'user', content: u },
                        ],
                    }, parcial => { st.textContent = 'A Ísis está montando o layout... (' + parcial.length.toLocaleString('pt-BR') + ' caracteres)'; });
                    if (!r.ok) throw new Error((r.d && r.d.error) || ('A Ísis não respondeu (HTTP ' + r.status + ').'));
                    if (r.d.cortado) throw new Error('A resposta da Ísis foi cortada pelo limite do modelo. Simplifique o pedido ou escolha outro modelo no painel dela.');
                    const texto = r.d.text;
                    let t = String(texto || '').trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
                    const ini = t.indexOf('{'), fim = t.lastIndexOf('}');
                    if (ini >= 0 && fim > ini) t = t.slice(ini, fim + 1);
                    const data = JSON.parse(t);
                    // tag inventada pela IA vira texto fixo, para não gravar placeholder inválido no ACTO
                    const tags = new Set(camposFluxo.map(c => c.tag));
                    (data.sections || []).forEach(s => (s.fields || []).forEach(f => {
                        const tp = String(f.type || '').toUpperCase();
                        if ((tp === 'TEXTBOX' || tp === 'TEXTAREA') && f.identifier && !tags.has(String(f.identifier).trim())) {
                            f.type = 'LABEL'; f.label = f.label || String(f.identifier); f.identifier = '';
                        }
                    }));
                    aplicarLayout(data, substituir);
                    document.getElementById('edIaModal').classList.remove('on');
                } catch (err) {
                    st.style.color = 'var(--danger)';
                    st.textContent = /JSON/i.test(String(err && err.message)) && !/layout|sections/i.test(String(err.message))
                        ? 'A Ísis respondeu em um formato que não pôde ser lido. Tente de novo ou simplifique o pedido. O layout atual foi mantido.'
                        : (err.message || String(err)) + ' O layout atual foi mantido.';
                } finally {
                    btn.disabled = false;
                }
            };
            document.addEventListener('keydown', (e) => {
                if (e.key !== 'Escape') return;
                ['edHtmlModal', 'edIaModal', 'edAjudaModal'].forEach(id => {
                    const m = document.getElementById(id);
                    if (m) m.classList.remove('on');
                });
            });

            // Reimporta o corpo do alerta. Dois caminhos:
            //  · HTML gerado por este editor (tabela de 60 colunas) → seções/campos
            //    fiéis ao que foi desenhado;
            //  · qualquer outro HTML (o que o ACTO grava é `<div class="frstChild">`
            //    com texto e tags, sem tabela) → uma seção com um texto por bloco
            //    e uma caixa por tag. Antes disto o importador exigia `<table>` e
            //    o editor abria em branco para todo alerta criado no ACTO.
            // Devolve null só quando não há nada aproveitável no HTML.
            const RE_SO_TAGS = /^(\s*\{[^{}]+\}\s*)+$/;
            // Converte HTML existente em seções e campos.
            function importarCorpo(html) {
                if (!html || !html.trim()) return [];
                const doc = new DOMParser().parseFromString(html, 'text/html');
                const tabelas = [...doc.querySelectorAll('table')];
                if (!tabelas.length) return importarCorpoLivre(doc);

                const secs = [];
                tabelas.forEach((tb, ti) => {
                    state.sectionCounter++;
                    const ss = state.globalStyle.sectionStyle || {};
                    const prev = tb.previousElementSibling;
                    const temTitulo = !!(prev && prev.tagName === 'DIV' && !prev.querySelector('table'));
                    const sec = {
                        id: `sec-${state.sectionCounter}`,
                        title: temTitulo ? esc(prev.textContent.trim()) : ('SEÇÃO ' + (ti + 1)),
                        showTitle: temTitulo,
                        fontSize: ss.fontSize || '14',
                        bgColor: ss.bgColor || '#f2f2f2',
                        transparentBg: ss.transparentBg !== false,
                        showBorders: ss.showBorders !== false,
                        showUnderline: ss.showUnderline !== false,
                        fields: []
                    };
                    tb.querySelectorAll('td').forEach(td => {
                        const col = parseInt(td.getAttribute('colspan'), 10) || 60;
                        const img = td.querySelector('img');
                        const lab = td.querySelector('label');
                        const span = td.querySelector('span');
                        const val = td.querySelector('div');
                        // caixa sem rótulo: só o <div> com a tag
                        const soTag = !!(val && RE_SO_TAGS.test(val.textContent));
                        state.fieldCounter++;
                        const base = {
                            id: String(state.fieldCounter),
                            name: `Campo_${state.fieldCounter}`,
                            width: larguraDeColspan(col),
                            fontSize: state.globalStyle.fontSize || '12',
                            bold: false, italic: false,
                            textAlign: td.style.textAlign || 'left',
                            verticalAlign: td.style.verticalAlign || 'top',
                            marginLeft: '0',
                            url: ''
                        };
                        if (img) {
                            sec.fields.push({ ...base, type: 'IMAGE', label: lab ? esc(lab.textContent.trim()) : '', url: esc(img.getAttribute('src') || ''), identifier: '' });
                        } else if (lab || soTag) {
                            const alt = val ? parseInt(val.style.minHeight, 10) || 0 : 0;
                            sec.fields.push({
                                ...base,
                                type: alt >= 40 ? 'TEXTAREA' : 'TEXTBOX',
                                label: lab ? esc(lab.textContent.trim()) : '',
                                identifier: val ? esc(val.textContent.trim()) : ''
                            });
                        } else if (span) {
                            sec.fields.push({ ...base, type: 'LABEL', label: esc(span.textContent.trim()), identifier: '' });
                        } else if (td.textContent.trim()) {
                            sec.fields.push({ ...base, type: 'LABEL', label: esc(td.textContent.trim()), identifier: '' });
                        } else {
                            state.fieldCounter--;
                        }
                    });
                    secs.push(sec);
                });
                return secs;
            }

            // HTML livre (escrito no ACTO): remove a marcação de "badge" que a tela
            // nativa põe em volta das tags (`<span class="badge-tag" contenteditable=
            // "false">{TAG}<button>×</button></span>`), quebra o conteúdo em blocos
            // (div/p/br) e vira cada bloco em texto fixo ou em caixas de tag.
            function importarCorpoLivre(doc) {
                const body = doc.body;
                body.querySelectorAll('script,style,button').forEach(n => n.remove());
                body.querySelectorAll('span.badge-tag,span[contenteditable="false"]')
                    .forEach(s => s.replaceWith(doc.createTextNode(s.textContent)));

                const EH_BLOCO = /^(DIV|P|H[1-6]|UL|OL|LI|SECTION|ARTICLE|BLOCKQUOTE|PRE|TR|TD|TH)$/;
                const blocos = [];
                // percorre os filhos: elemento de bloco desce um nível, <br> fecha o
                // bloco corrente, o resto (texto/inline) acumula
                function varrer(el) {
                    let corrente = [];
                    // Fecha o bloco de texto acumulado na importação.
                    const fecha = () => { if (corrente.length) { blocos.push(corrente); corrente = []; } };
                    [...el.childNodes].forEach(n => {
                        if (n.nodeType === 1 && n.tagName === 'BR') { fecha(); return; }
                        if (n.nodeType === 1 && (EH_BLOCO.test(n.tagName) || n.querySelector('br,img,div,p'))) {
                            fecha(); varrer(n); return;
                        }
                        if (n.nodeType === 3 && !n.textContent.trim() && !corrente.length) return;
                        corrente.push(n);
                    });
                    fecha();
                }
                varrer(body);

                const campos = [];
                // Estrutura base de um campo importado.
                const base = () => {
                    state.fieldCounter++;
                    return {
                        id: String(state.fieldCounter), name: `Campo_${state.fieldCounter}`, width: '12',
                        fontSize: state.globalStyle.fontSize || '12', bold: false, italic: false,
                        textAlign: 'left', verticalAlign: 'top', marginLeft: '0', url: ''
                    };
                };
                blocos.forEach(nos => {
                    const img = nos.map(n => n.nodeType === 1 ? (n.tagName === 'IMG' ? n : n.querySelector('img')) : null).find(Boolean);
                    const texto = nos.map(n => n.textContent).join('').replace(/\u00a0/g, ' ').trim();
                    if (img && !texto) {
                        campos.push({ ...base(), type: 'IMAGE', label: '', url: esc(img.getAttribute('src') || ''), identifier: '' });
                        return;
                    }
                    if (!texto) return;
                    if (RE_SO_TAGS.test(texto)) {
                        // linha só de tags → uma caixa por tag, lado a lado somando 12
                        const tags = texto.match(/\{[^{}]+\}/g) || [];
                        const larg = Math.max(1, Math.floor(12 / tags.length));
                        tags.forEach((tag, i) => {
                            const info = camposFluxo.find(c => c.tag === tag);
                            campos.push({
                                ...base(), type: 'TEXTBOX', label: '', identifier: esc(tag),
                                name: info ? info.rotulo : `Campo_${state.fieldCounter}`,
                                width: String(i === tags.length - 1 ? 12 - larg * (tags.length - 1) : larg)
                            });
                        });
                        return;
                    }
                    // texto com (ou sem) tags no meio: vira texto fixo; a tag fica
                    // literal no texto e o ACTO a substitui do mesmo jeito
                    const elementos = nos.filter(n => n.nodeType === 1);
                    const negrito = elementos.length > 0 && elementos.every(n => n.tagName === 'B' || n.tagName === 'STRONG')
                        && nos.every(n => n.nodeType === 1 || !n.textContent.trim());
                    campos.push({ ...base(), type: 'LABEL', label: esc(texto), identifier: '', bold: negrito });
                });
                if (!campos.length) return null;

                state.sectionCounter++;
                return [{
                    id: `sec-${state.sectionCounter}`,
                    title: 'MENSAGEM', showTitle: false,
                    fontSize: (state.globalStyle.sectionStyle || {}).fontSize || '14',
                    bgColor: '#f2f2f2', transparentBg: true, showBorders: false, showUnderline: false,
                    fields: campos
                }];
            }

            window.__corpoEditor = {
                setCampos(campos) { renderPaletaCampos(campos); },
                // devolve false quando o corpo existente não é editável visualmente.
                // `opts.secaoInicial` (título): sem nenhuma seção depois de
                // carregar, já abre uma vazia, pronta para receber o arrasto.
                carregar(html, opts) {
                    state.sections = [];
                    state.sectionCounter = 0;
                    state.fieldCounter = 0;
                    state.selectedFieldId = null;
                    state.selectedFieldIds = [];
                    state.selectedSectionId = null;
                    const secs = importarCorpo(html);
                    if (secs !== null) state.sections = secs;
                    if (opts && opts.secaoInicial && !state.sections.length) {
                        state.sectionCounter++;
                        const ss = state.globalStyle.sectionStyle || {};
                        state.sections.push({
                            id: `sec-${state.sectionCounter}`, title: esc(String(opts.secaoInicial)), showTitle: false,
                            fontSize: ss.fontSize || "14", bgColor: ss.bgColor || "#f2f2f2",
                            transparentBg: ss.transparentBg !== false, showBorders: ss.showBorders !== false,
                            showUnderline: ss.showUnderline !== false, fields: []
                        });
                    }
                    renderAllSections();
                    return secs !== null;
                },
                obterHtml() { return generateExportHTML(state); }
            };

            document.addEventListener('keydown', (e) => {
                // Se o foco estiver em um input ou textarea, não deletar o componente
                if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
                    return;
                }

                if (e.key === 'Delete') {
                    if (state.selectedFieldId) {
                        document.getElementById('remove-field-btn').click();
                    } else if (state.selectedSectionId) {
                        document.getElementById('remove-sec-btn').click();
                    }
                }
            });
        });
    
