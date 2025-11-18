const express = require('express');
const mysql = require('mysql2');
const path = require('path');
const multer = require('multer'); 
const fs = require('fs'); 

const app = express();
const port = 3000;

// =================================================================
// 1. CONFIGURAÇÃO E CONEXÃO COM O BANCO DE DADOS
// =================================================================

const connection = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: '123456', // Sua senha
    database: 'materiais_didaticos', // <<-- CORRIGIDO PARA O NOME CORRETO DO SEU BD
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

connection.getConnection(err => {
    if (err) {
        // Agora, se der erro, é problema de senha, usuário ou serviço MySQL parado.
        console.error('ERRO CRÍTICO: Falha ao conectar ao MySQL:', err.message);
        process.exit(1); 
    }
    console.log('Servidor conectado ao MySQL com sucesso!');
});


// =================================================================
// 2. CONFIGURAÇÃO DO UPLOAD DE ARQUIVOS (MULTER)
// =================================================================

// Cria a pasta 'uploads' se ela não existir
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/'); 
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });


// =================================================================
// 3. MIDDLEWARES GERAIS
// =================================================================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Serve os arquivos estáticos (CSS, JS) da pasta 'public'
app.use(express.static(path.join(__dirname, 'public'))); 
// Permite que arquivos dentro da pasta 'uploads' sejam acessíveis via URL
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));


// =================================================================
// 4. ROTAS ESTÁTICAS E DOWNLOAD
// =================================================================

// Rota de correção: Serve o index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Rota GET para Download de Arquivo
app.get('/download/:filename', (req, res) => {
    const filename = req.params.filename;
    const finalFilePath = path.join(__dirname, 'uploads', filename);

    res.download(finalFilePath, (err) => {
        if (err) {
            console.error('Erro no download:', err);
            if (err.code === 'ENOENT') {
                 res.status(404).send('Arquivo não encontrado no servidor.');
            } else {
                 res.status(500).send('Erro ao tentar baixar o arquivo.');
            }
        }
    });
});


// =================================================================
// 5. ROTAS (ENDPOINTS) DA API
// =================================================================

// 5.1. Rota GET: Listar e Buscar Materiais
app.get('/api/materiais', async (req, res) => {
    const { area, status } = req.query; 
    
    let sql = `
        SELECT id, titulo, tipo, status_validacao, data_upload, unidade_curricular, area, caminho_arquivo 
        FROM materiais WHERE 1=1
    `;
    let params = [];
    
    if (area) {
        sql += ' AND area LIKE ?';
        params.push(`%${area}%`);
    }
    if (status) {
        sql += ' AND status_validacao = ?';
        params.push(status);
    }

    sql += ' ORDER BY data_upload DESC'; 
    
    try {
        const [results] = await connection.promise().query(sql, params);
        res.json(results);
    } catch (err) {
        console.error('Erro ao buscar materiais:', err);
        res.status(500).json({ error: 'Erro interno ao buscar materiais.' });
    }
});

// 5.2. Rota POST: Cadastrar novo material COM UPLOAD
app.post('/api/materiais', upload.single('arquivo'), async (req, res) => {
    const { titulo, tipo, unidade_curricular, area } = req.body;
    
    const caminho_arquivo = req.file ? `/uploads/${req.file.filename}` : null; 
    
    if (!titulo || !area || !caminho_arquivo) {
        return res.status(400).json({ error: 'Título, Área e Arquivo são obrigatórios para o cadastro.' });
    }

    // Se estiver usando a tabela 'usuarios', precisamos de um instrutor_id. 
    // Usaremos um valor fixo (2, do instrutor que você criou) por simplicidade no frontend.
    const instrutor_id = 2; 

    const sql = 'INSERT INTO materiais (titulo, tipo, unidade_curricular, area, caminho_arquivo, instrutor_id) VALUES (?, ?, ?, ?, ?, ?)';
    const values = [titulo, tipo || 'Recurso Digital', unidade_curricular || null, area, caminho_arquivo, instrutor_id];

    try {
        const [result] = await connection.promise().query(sql, values);
        res.status(201).json({ 
            message: 'Material cadastrado e arquivo enviado com sucesso!', 
            id: result.insertId 
        });
    } catch (err) {
        console.error('Erro ao cadastrar material:', err);
        res.status(500).json({ error: 'Erro ao cadastrar material no banco de dados.' });
    }
});

// 5.3. Rota PUT: Validação por Coordenador 
app.put('/api/validacao/:id', async (req, res) => {
    const materialId = req.params.id;
    const { novo_status, observacoes, coordenador_id = 1 } = req.body; 

    if (!['aprovado', 'reprovado'].includes(novo_status)) {
        return res.status(400).json({ error: 'Status de validação inválido.' });
    }

    try {
        await connection.promise().beginTransaction();

        const sqlUpdateMaterial = 'UPDATE materiais SET status_validacao = ? WHERE id = ?';
        await connection.promise().query(sqlUpdateMaterial, [novo_status, materialId]);

        const sqlInsertValidacao = 'INSERT INTO validacoes (material_id, coordenador_id, status, observacoes) VALUES (?, ?, ?, ?)';
        await connection.promise().query(sqlInsertValidacao, [materialId, coordenador_id, novo_status, observacoes]);
        
        await connection.promise().commit();

        res.json({ message: `Material ${novo_status} com sucesso!` });

    } catch (err) {
        await connection.promise().rollback();
        console.error('Erro durante a transação de validação:', err);
        res.status(500).json({ error: 'Erro ao validar material.' });
    }
});

// 5.4. Rota PUT: Editar Dados do Material
app.put('/api/materiais/:id', async (req, res) => {
    const materialId = req.params.id;
    const { titulo, tipo, unidade_curricular, area } = req.body; 

    if (!titulo || !area) {
        return res.status(400).json({ error: 'Título e Área são campos obrigatórios.' });
    }

    try {
        const query = `
            UPDATE materiais 
            SET titulo = ?, tipo = ?, unidade_curricular = ?, area = ?
            WHERE id = ?
        `;
        const [result] = await connection.promise().query(query, 
            [titulo, tipo || 'Recurso Digital', unidade_curricular || null, area, materialId]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Material não encontrado.' });
        }
        
        res.status(200).json({ message: 'Material atualizado com sucesso.' });
    } catch (error) {
        console.error('Erro ao editar material:', error);
        res.status(500).json({ error: 'Erro interno do servidor ao editar material.' });
    }
});

// 5.5. Rota DELETE: Excluir Material
app.delete('/api/materiais/:id', async (req, res) => {
    const materialId = req.params.id;

    if (!materialId) {
        return res.status(400).json({ error: 'ID do material é obrigatório.' });
    }

    try {
        await connection.promise().beginTransaction();

        // 1. Exclui primeiro os registros relacionados na tabela validacoes
        await connection.promise().query('DELETE FROM validacoes WHERE material_id = ?', [materialId]);
        
        // 2. Exclui o material principal
        const [result] = await connection.promise().query('DELETE FROM materiais WHERE id = ?', [materialId]);
        
        await connection.promise().commit();

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Material não encontrado.' });
        }
        
        res.status(200).json({ message: 'Material e validações associadas excluídos com sucesso.' });
    } catch (error) {
        await connection.promise().rollback(); 
        console.error('Erro ao excluir material:', error);
        res.status(500).json({ error: 'Erro interno do servidor ao excluir material.' });
    }
});


// =================================================================
// 6. INICIALIZAÇÃO DO SERVIDOR
// =================================================================
app.listen(port, () => {
    console.log(`Servidor rodando em http://localhost:${port}`);
    console.log(`Acesse a aplicação em http://localhost:${port}`);
});