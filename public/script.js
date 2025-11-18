// public/script.js - CÓDIGO FINAL

const API_URL = 'http://localhost:3000/api/materiais';
const formMaterial = document.getElementById('form-material');
const formFiltro = document.getElementById('form-filtro');
const tabelaMateriaisBody = document.querySelector('#tabela-materiais tbody');
const tabelaMateriaisSection = document.getElementById('lista-materiais');
const formValidacao = document.getElementById('form-validacao');
const validacaoSecao = document.getElementById('secao-validacao');


// =================================================================
// 1. RENDERIZAÇÃO E BUSCA DE MATERIAIS (GET)
// =================================================================

async function fetchMaterials(filters = {}) {
    tabelaMateriaisBody.innerHTML = '<tr><td colspan="7">Buscando...</td></tr>';
    tabelaMateriaisSection.style.display = 'block';
    
    const params = new URLSearchParams();
    if (filters.area) params.append('area', filters.area);
    if (filters.status) params.append('status', filters.status);

    const url = `${API_URL}?${params.toString()}`;

    try {
        const response = await fetch(url);
        const materials = await response.json();
        renderMaterials(materials);

    } catch (error) {
        tabelaMateriaisBody.innerHTML = `<tr><td colspan="7" class="status-reprovado">Erro ao carregar materiais: ${error.message}</td></tr>`;
        console.error('Erro na API GET:', error);
    }
}

function renderMaterials(materials) {
    if (!materials || materials.length === 0) {
        tabelaMateriaisBody.innerHTML = '<tr><td colspan="7">Nenhum material encontrado.</td></tr>';
        return;
    }

    tabelaMateriaisBody.innerHTML = materials.map(material => {
        const date = new Date(material.data_upload).toLocaleDateString('pt-BR');
        let statusClass = material.status_validacao; 
        
        // Extrai o nome do arquivo para o link de download
        const filename = material.caminho_arquivo ? material.caminho_arquivo.split('/uploads/')[1] : null;
        const downloadLink = filename 
            ? `<a href="/download/${filename}" class="btn-download" download>Download</a>` 
            : 'S/ Arquivo';
        
        return `
            <tr>
                <td data-label="ID">${material.id}</td>
                <td data-label="Título">${material.titulo}</td>
                <td data-label="Tipo">${material.tipo || 'N/A'}</td>
                <td data-label="Área">${material.area}</td>
                <td data-label="Status" class="status-${statusClass}">${material.status_validacao.toUpperCase()}</td>
                <td data-label="Data Upload">${date}</td>
                <td data-label="Ações">
                    <button class="btn-abrir-validacao" data-id="${material.id}" data-status="${material.status_validacao}">Validar</button>
                    <button class="btn-editar" data-id="${material.id}" 
                            data-titulo="${material.titulo}" data-area="${material.area}" data-tipo="${material.tipo}">Editar</button>
                    <button class="btn-excluir" data-id="${material.id}">Excluir</button>
                    ${downloadLink}
                </td>
            </tr>
        `;
    }).join('');

    addMaterialActionListeners();
}

function addMaterialActionListeners() {
    document.querySelectorAll('.btn-abrir-validacao').forEach(button => {
        button.addEventListener('click', handleOpenValidation);
    });
    document.querySelectorAll('.btn-editar').forEach(button => {
        button.addEventListener('click', handleEdit);
    });
    document.querySelectorAll('.btn-excluir').forEach(button => {
        button.addEventListener('click', handleDelete);
    });
}


// =================================================================
// 2. CADASTRO DE MATERIAL (POST com FormData para o arquivo)
// =================================================================

formMaterial.addEventListener('submit', async (e) => {
    e.preventDefault();

    const titulo = document.getElementById('titulo').value;
    const tipo = document.getElementById('tipo').value;
    const area = document.getElementById('area').value;
    const fileInput = document.getElementById('arquivo'); 

    const formData = new FormData();
    formData.append('titulo', titulo);
    formData.append('tipo', tipo);
    formData.append('area', area);
    
    if (fileInput.files.length > 0) {
        formData.append('arquivo', fileInput.files[0]);
    } else {
         alert('Por favor, selecione um arquivo para upload.');
         return;
    }
    
    formData.append('unidade_curricular', 'Não Informada');

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = response.status === 400 ? await response.json() : { error: response.statusText };
            throw new Error('Falha ao cadastrar: ' + (errorData.error || 'Erro desconhecido.'));
        }

        alert('Material e Arquivo cadastrados com sucesso e enviados para validação!');
        formMaterial.reset();
        fetchMaterials(); 

    } catch (error) {
        alert('Erro ao cadastrar material: ' + error.message);
        console.error('Erro na API POST:', error);
    }
});


// =================================================================
// 3. FILTRO DE BUSCA
// =================================================================

formFiltro.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const filters = {
        area: document.getElementById('filtro-area').value,
        status: document.getElementById('filtro-status').value
    };
    
    for (const key in filters) {
        if (!filters[key]) delete filters[key];
    }

    fetchMaterials(filters);
});

// =================================================================
// 4. EDIÇÃO E EXCLUSÃO (PUT e DELETE)
// =================================================================

async function handleDelete(e) {
    const id = e.target.dataset.id;
    if (!confirm(`Tem certeza que deseja EXCLUIR o material ID ${id}? Esta ação é irreversível.`)) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/${id}`, {
            method: 'DELETE'
        });

        if (!response.ok) {
            throw new Error(`Falha ao excluir. Erro: ${response.statusText}`);
        }

        alert(`Material ID ${id} excluído com sucesso.`);
        fetchMaterials(); 
    } catch (error) {
        alert('Erro ao excluir material: ' + error.message);
        console.error('Erro na API DELETE:', error);
    }
}

async function handleEdit(e) {
    const id = e.target.dataset.id;
    const oldTitle = e.target.dataset.titulo;
    const oldArea = e.target.dataset.area;
    const oldTipo = e.target.dataset.tipo;
    
    const newTitle = prompt(`Editando ID ${id}:\nNovo Título:`, oldTitle);
    if (newTitle === null || newTitle.trim() === '') return; 
    
    const newArea = prompt(`Editando ID ${id}:\nNova Área:`, oldArea);
    if (newArea === null || newArea.trim() === '') return; 
    
    const newTipo = prompt(`Editando ID ${id}:\nNovo Tipo (Ex: Recurso Digital):`, oldTipo);
    if (newTipo === null || newTipo.trim() === '') return; 

    const updatedMaterial = {
        titulo: newTitle,
        area: newArea,
        tipo: newTipo, 
        unidade_curricular: 'Não Informada'
    };

    try {
        const response = await fetch(`${API_URL}/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedMaterial)
        });

        if (!response.ok) {
            throw new Error(`Falha ao editar. Erro: ${response.statusText}`);
        }

        alert(`Material ID ${id} atualizado com sucesso.`);
        fetchMaterials(); 
    } catch (error) {
        alert('Erro ao editar material: ' + error.message);
        console.error('Erro na API PUT (Edição):', error);
    }
}


// =================================================================
// 5. VALIDAÇÃO DE MATERIAL
// =================================================================

function handleOpenValidation(e) {
    const id = e.target.dataset.id;
    const status = e.target.dataset.status;

    if (status !== 'pendente') {
        alert(`O material ID ${id} já possui um status final (${status}).`);
        return;
    }

    document.getElementById('validacao-id').value = id;
    validacaoSecao.style.display = 'block';
    
    validacaoSecao.scrollIntoView({ behavior: 'smooth' });
}

formValidacao.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const materialId = document.getElementById('validacao-id').value;
    const novoStatus = document.getElementById('validacao-status').value;
    const observacoes = document.getElementById('validacao-obs').value;

    if (!observacoes.trim()) {
         alert('Observações são obrigatórias para registrar a validação.');
         return;
    }

    try {
        const response = await fetch(`http://localhost:3000/api/validacao/${materialId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                novo_status: novoStatus,
                observacoes: observacoes,
                coordenador_id: 1 
            })
        });

        if (!response.ok) {
            throw new Error(`Falha na validação. Erro: ${response.statusText}`);
        }

        alert(`Material ID ${materialId} foi marcado como ${novoStatus} com sucesso!`);
        formValidacao.reset();
        validacaoSecao.style.display = 'none';
        fetchMaterials(); 

    } catch (error) {
        alert('Erro ao validar material: ' + error.message);
        console.error('Erro na API PUT (Validação):', error);
    }
});


// =================================================================
// 6. INICIALIZAÇÃO
// =================================================================

document.addEventListener('DOMContentLoaded', () => {
    fetchMaterials();
});