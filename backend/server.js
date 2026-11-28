const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

const db = new sqlite3.Database('./fila.db', (err) => {
  if (err) {
    console.error('Erro ao conectar ao banco de dados:', err.message);
  } else {
    console.log('Conectado ao banco de dados SQLite.');
  }
});

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS fila (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      numero TEXT NOT NULL,
      nome TEXT NOT NULL,
      servico TEXT NOT NULL,
      observacao TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Aguardando',
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Garante coluna observacao caso o fila.db já exista de antes
  db.run(`ALTER TABLE fila ADD COLUMN observacao TEXT DEFAULT ''`, () => {});
});

const STATUS_VALIDOS = ['Aguardando', 'Atendendo', 'Finalizado'];

// Ordena: Atendendo primeiro, depois Preferencial antes das demais, e por ordem de chegada (id ASC)
const ORDEM_FILA_SQL = `
  ORDER BY
    CASE WHEN status = 'Atendendo' THEN 0 ELSE 1 END ASC,
    CASE WHEN servico = 'Preferencial' THEN 0 ELSE 1 END ASC,
    id ASC
`;

function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function getQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

function allQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// 1. GET /fila - Lista senhas ativas ordenadas por prioridade e chegada (suporta ?incluirFinalizados=true)
app.get('/fila', async (req, res) => {
  try {
    const incluirFinalizados = req.query.incluirFinalizados === 'true';
    const sql = incluirFinalizados
      ? `SELECT * FROM fila ${ORDEM_FILA_SQL}`
      : `SELECT * FROM fila WHERE status != 'Finalizado' ${ORDEM_FILA_SQL}`;
    const rows = await allQuery(sql);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar a fila.', detalhe: err.message });
  }
});

// 2. GET /fila/atual - Retorna a senha que está sendo atendida no momento
app.get('/fila/atual', async (req, res) => {
  try {
    const row = await getQuery(
      `SELECT * FROM fila WHERE status = 'Atendendo' ORDER BY id ASC LIMIT 1`
    );
    res.json(row || null);
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar senha atual.', detalhe: err.message });
  }
});

// 3. POST /fila - Gera e salva uma nova senha digital no banco
app.post('/fila', async (req, res) => {
  try {
    const nome = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
    const servico = typeof req.body.servico === 'string' ? req.body.servico.trim() : '';
    const observacao = typeof req.body.observacao === 'string' ? req.body.observacao.trim() : '';

    if (!nome || !servico) {
      return res.status(400).json({ erro: 'Nome e serviço são obrigatórios.' });
    }

    const row = await getQuery(`SELECT MAX(id) AS maxId FROM fila`);
    const proximoId = (row && row.maxId ? row.maxId : 0) + 1;
    const prefixo = servico === 'Preferencial' ? 'P' : 'N';
    const numero = `#${prefixo}${String(proximoId).padStart(3, '0')}`;

    const inserted = await runQuery(
      `INSERT INTO fila (numero, nome, servico, observacao, status) VALUES (?, ?, ?, ?, 'Aguardando')`,
      [numero, nome, servico, observacao]
    );

    const createdRow = await getQuery(`SELECT * FROM fila WHERE id = ?`, [inserted.lastID]);
    res.status(201).json(createdRow);
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao salvar senha.', detalhe: err.message });
  }
});

// 4. PUT /fila/:id - Atualiza os dados (nome, serviço ou observação) de uma senha
app.put('/fila/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const nome = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
    const servico = typeof req.body.servico === 'string' ? req.body.servico.trim() : '';
    const observacao = typeof req.body.observacao === 'string' ? req.body.observacao.trim() : '';

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ erro: 'ID inválido.' });
    }
    if (!nome || !servico) {
      return res.status(400).json({ erro: 'Nome e serviço são obrigatórios para atualizar.' });
    }

    const prefixo = servico === 'Preferencial' ? 'P' : 'N';
    const numeroAtualizado = `#${prefixo}${String(id).padStart(3, '0')}`;

    const updated = await runQuery(
      `UPDATE fila SET numero = ?, nome = ?, servico = ?, observacao = ? WHERE id = ?`,
      [numeroAtualizado, nome, servico, observacao, id]
    );

    if (updated.changes === 0) {
      return res.status(404).json({ erro: 'Senha não encontrada.' });
    }

    const updatedRow = await getQuery(`SELECT * FROM fila WHERE id = ?`, [id]);
    res.json({ mensagem: 'Senha atualizada com sucesso!', senha: updatedRow });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao atualizar senha.', detalhe: err.message });
  }
});

// 5. PATCH /fila/:id/status - Avança/altera o status (Aguardando -> Atendendo -> Finalizado)
app.patch('/fila/:id/status', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ erro: 'ID inválido.' });
    }
    if (!STATUS_VALIDOS.includes(status)) {
      return res.status(400).json({
        erro: `Status inválido. Use um de: ${STATUS_VALIDOS.join(', ')}.`,
      });
    }

    const alvo = await getQuery(`SELECT * FROM fila WHERE id = ?`, [id]);
    if (!alvo) {
      return res.status(404).json({ erro: 'Senha não encontrada.' });
    }

    if (status === 'Atendendo') {
      await runQuery(
        `UPDATE fila SET status = 'Finalizado' WHERE status = 'Atendendo' AND id != ?`,
        [id]
      );
    }

    await runQuery(`UPDATE fila SET status = ? WHERE id = ?`, [status, id]);
    const updatedRow = await getQuery(`SELECT * FROM fila WHERE id = ?`, [id]);

    res.json({ mensagem: `Status alterado para ${status}.`, senha: updatedRow });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao alterar status.', detalhe: err.message });
  }
});

// 6a. DELETE /fila/historico - Limpa apenas os atendimentos já finalizados
app.delete('/fila/historico', async (req, res) => {
  try {
    const result = await runQuery(`DELETE FROM fila WHERE status = 'Finalizado'`);
    res.json({ mensagem: 'Histórico de finalizados limpo.', removidos: result.changes });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao limpar histórico.', detalhe: err.message });
  }
});

// 6b. DELETE /fila/:id - Cancela e remove uma senha da fila
app.delete('/fila/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ erro: 'ID inválido.' });
    }

    const result = await runQuery(`DELETE FROM fila WHERE id = ?`, [id]);
    if (result.changes === 0) {
      return res.status(404).json({ erro: 'Senha não encontrada.' });
    }

    res.json({ mensagem: 'Senha removida da fila com sucesso.' });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao remover senha.', detalhe: err.message });
  }
});

const PORT = 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});