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
      status TEXT NOT NULL DEFAULT 'Aguardando',
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
});

const STATUS_VALIDOS = ['Aguardando', 'Atendendo', 'Finalizado'];

// 1. GET /fila - Lista todas as senhas ativas ordenadas por chegada (e opcionalmente ?incluirFinalizados=true)
app.get('/fila', (req, res) => {
  const incluirFinalizados = req.query.incluirFinalizados === 'true';
  const sql = incluirFinalizados
    ? `SELECT * FROM fila ORDER BY id ASC`
    : `SELECT * FROM fila WHERE status != 'Finalizado' ORDER BY id ASC`;

  db.all(sql, [], (err, rows) => {
    if (err) {
      return res.status(500).json({ erro: 'Erro ao buscar a fila.', detalhe: err.message });
    }
    res.json(rows);
  });
});

// 2. GET /fila/atual - Retorna a senha que está sendo atendida no momento
app.get('/fila/atual', (req, res) => {
  db.get(
    `SELECT * FROM fila WHERE status = 'Atendendo' ORDER BY id ASC LIMIT 1`,
    [],
    (err, row) => {
      if (err) {
        return res.status(500).json({ erro: 'Erro ao buscar senha atual.', detalhe: err.message });
      }
      res.json(row || null);
    }
  );
});

// 3. POST /fila - Gera e salva uma nova senha digital no banco
app.post('/fila', (req, res) => {
  const nome = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
  const servico = typeof req.body.servico === 'string' ? req.body.servico.trim() : '';

  if (!nome || !servico) {
    return res.status(400).json({ erro: 'Nome e serviço são obrigatórios.' });
  }

  db.get(`SELECT MAX(id) AS maxId FROM fila`, [], (err, row) => {
    if (err) {
      return res.status(500).json({ erro: 'Erro ao calcular próxima senha.', detalhe: err.message });
    }

    const proximoId = (row && row.maxId ? row.maxId : 0) + 1;
    const numero = `#${String(proximoId).padStart(3, '0')}`;

    db.run(
      `INSERT INTO fila (numero, nome, servico, status) VALUES (?, ?, ?, 'Aguardando')`,
      [numero, nome, servico],
      function (insertErr) {
        if (insertErr) {
          return res.status(500).json({ erro: 'Erro ao salvar senha.', detalhe: insertErr.message });
        }

        db.get(`SELECT * FROM fila WHERE id = ?`, [this.lastID], (selectErr, createdRow) => {
          if (selectErr) {
            return res.status(500).json({ erro: 'Senha criada, mas houve erro ao consultar.' });
          }
          res.status(201).json(createdRow);
        });
      }
    );
  });
});

// 4. PUT /fila/:id - Atualiza os dados (nome ou serviço) de uma senha
app.put('/fila/:id', (req, res) => {
  const id = Number(req.params.id);
  const nome = typeof req.body.nome === 'string' ? req.body.nome.trim() : '';
  const servico = typeof req.body.servico === 'string' ? req.body.servico.trim() : '';

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ erro: 'ID inválido.' });
  }
  if (!nome || !servico) {
    return res.status(400).json({ erro: 'Nome e serviço são obrigatórios para atualizar.' });
  }

  db.run(
    `UPDATE fila SET nome = ?, servico = ? WHERE id = ?`,
    [nome, servico, id],
    function (err) {
      if (err) {
        return res.status(500).json({ erro: 'Erro ao atualizar senha.', detalhe: err.message });
      }
      if (this.changes === 0) {
        return res.status(404).json({ erro: 'Senha não encontrada.' });
      }

      db.get(`SELECT * FROM fila WHERE id = ?`, [id], (selectErr, updatedRow) => {
        if (selectErr) {
          return res.status(500).json({ erro: 'Erro ao consultar senha atualizada.' });
        }
        res.json({ mensagem: 'Senha atualizada com sucesso!', senha: updatedRow });
      });
    }
  );
});

// 5. PATCH /fila/:id/status - Avança/altera o status (Aguardando -> Atendendo -> Finalizado)
app.patch('/fila/:id/status', (req, res) => {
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

  const atualizarStatus = () => {
    db.run(`UPDATE fila SET status = ? WHERE id = ?`, [status, id], function (err) {
      if (err) {
        return res.status(500).json({ erro: 'Erro ao alterar status.', detalhe: err.message });
      }
      if (this.changes === 0) {
        return res.status(404).json({ erro: 'Senha não encontrada.' });
      }

      db.get(`SELECT * FROM fila WHERE id = ?`, [id], (selectErr, updatedRow) => {
        if (selectErr) {
          return res.status(500).json({ erro: 'Erro ao consultar senha.' });
        }
        res.json({ mensagem: `Status alterado para ${status}.`, senha: updatedRow });
      });
    });
  };

  if (status === 'Atendendo') {
    db.run(
      `UPDATE fila SET status = 'Finalizado' WHERE status = 'Atendendo' AND id != ?`,
      [id],
      (err) => {
        if (err) {
          return res.status(500).json({ erro: 'Erro ao encerrar atendimento anterior.', detalhe: err.message });
        }
        atualizarStatus();
      }
    );
  } else {
    atualizarStatus();
  }
});

// 6. DELETE /fila/:id - Cancela e remove uma senha da fila
app.delete('/fila/:id', (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ erro: 'ID inválido.' });
  }

  db.run(`DELETE FROM fila WHERE id = ?`, [id], function (err) {
    if (err) {
      return res.status(500).json({ erro: 'Erro ao remover senha.', detalhe: err.message });
    }
    if (this.changes === 0) {
      return res.status(404).json({ erro: 'Senha não encontrada.' });
    }
    res.json({ mensagem: 'Senha removida da fila com sucesso.' });
  });
});

const PORT = 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});