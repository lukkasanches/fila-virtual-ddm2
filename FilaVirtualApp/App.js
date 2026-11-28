import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  Alert,
  ActivityIndicator,
  Vibration,
} from 'react-native';
import axios from 'axios';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

const API_URL = 'http://192.168.1.17:3000';
const TEMPO_MEDIO_MIN = 4;

const SERVICOS_DISPONIVEIS = [
  { nome: 'Atendimento Comum', descricao: 'Atendimento geral por ordem de chegada' },
  { nome: 'Preferencial', descricao: 'Prioridade na fila (idosos, gestantes, PCD, etc.)' },
  { nome: 'Retirada Rápida', descricao: 'Entrega ou retirada rápida de documentos/pedidos' },
];

const Tab = createBottomTabNavigator();

function formatarTempoEspera(pessoasNaFrente) {
  if (pessoasNaFrente <= 0) return 'Próximo a ser chamado';
  const minutos = pessoasNaFrente * TEMPO_MEDIO_MIN;
  if (minutos < 60) return `~${minutos} min de espera`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto > 0 ? `~${horas}h ${resto}min` : `~${horas}h`;
}

// ----------------------------------------------------------------------------
// 1. TELA INICIAL (Painel da Fila / Home)
// ----------------------------------------------------------------------------
function PainelFilaScreen({ navigation, fila, atendimentoAtual, carregando, onAtualizar }) {
  const [busca, setBusca] = useState('');
  const [filtroServico, setFiltroServico] = useState('Todos');

  const aguardando = fila.filter((item) => item.status === 'Aguardando');

  const filaFiltrada = fila.filter((item) => {
    const termo = busca.trim().toLowerCase();
    const bateBusca =
      !termo ||
      item.nome.toLowerCase().includes(termo) ||
      item.numero.toLowerCase().includes(termo) ||
      (item.observacao && item.observacao.toLowerCase().includes(termo));
    const bateFiltro = filtroServico === 'Todos' || item.servico === filtroServico;
    return bateBusca && bateFiltro;
  });

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.titulo}>Fila Virtual</Text>
          <Text style={styles.subtituloTopo}>Acompanhamento em tempo real</Text>
        </View>
        <TouchableOpacity style={styles.btnSecundarioSmall} onPress={onAtualizar}>
          <Text style={styles.btnSecundarioTexto}>Atualizar</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.painelAtual}>
        <Text style={styles.painelLabel}>CHAMANDO AGORA</Text>
        {atendimentoAtual ? (
          <>
            <Text style={styles.senhaDestaque}>{atendimentoAtual.numero}</Text>
            <Text style={styles.nomeDestaque}>
              {atendimentoAtual.nome} • {atendimentoAtual.servico}
            </Text>
            {!!atendimentoAtual.observacao && (
              <Text style={styles.obsDestaque}>Assunto: {atendimentoAtual.observacao}</Text>
            )}
          </>
        ) : (
          <Text style={styles.semAtendimento}>Nenhuma senha em atendimento no momento</Text>
        )}
      </View>

      <View style={styles.resumoCard}>
        <View>
          <Text style={styles.resumoTitulo}>Em espera</Text>
          <Text style={styles.resumoValor}>
            {aguardando.length} {aguardando.length === 1 ? 'pessoa' : 'pessoas'}
          </Text>
          <Text style={styles.resumoTempo}>{formatarTempoEspera(aguardando.length)}</Text>
        </View>
        <TouchableOpacity
          style={styles.btnPrimario}
          onPress={() => navigation.navigate('NovaSenha')}
        >
          <Text style={styles.btnPrimarioTexto}>+ Retirar Senha</Text>
        </TouchableOpacity>
      </View>

      <TextInput
        style={styles.inputBusca}
        placeholder="Buscar por nome, senha (#P001) ou assunto..."
        placeholderTextColor="#94a3b8"
        value={busca}
        onChangeText={setBusca}
      />

      <View style={styles.filtrosRow}>
        {['Todos', 'Preferencial', 'Atendimento Comum', 'Retirada Rápida'].map((cat) => {
          const ativo = filtroServico === cat;
          return (
            <TouchableOpacity
              key={cat}
              style={[styles.filtroChip, ativo && styles.filtroChipAtivo]}
              onPress={() => setFiltroServico(cat)}
            >
              <Text style={[styles.filtroChipTexto, ativo && styles.filtroChipTextoAtivo]}>
                {cat === 'Atendimento Comum' ? 'Comum' : cat === 'Retirada Rápida' ? 'Rápida' : cat}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.secaoTitulo}>Ordem da Fila ({filaFiltrada.length})</Text>

      {carregando && fila.length === 0 ? (
        <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 20 }} />
      ) : (
        <FlatList
          data={filaFiltrada}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ paddingBottom: 24 }}
          ListEmptyComponent={
            <Text style={styles.textoVazio}>Nenhuma senha encontrada para esse filtro.</Text>
          }
          renderItem={({ item }) => {
            const posicaoNaFila = aguardando.findIndex((a) => a.id === item.id) + 1;
            const ehPreferencial = item.servico === 'Preferencial';

            return (
              <View
                style={[
                  styles.cardItem,
                  ehPreferencial && item.status === 'Aguardando' && styles.cardPreferencial,
                ]}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.itemNumero, ehPreferencial && { color: '#7c3aed' }]}>
                      {item.numero}
                    </Text>
                    {ehPreferencial && (
                      <View style={styles.badgePreferencial}>
                        <Text style={styles.badgePreferencialTexto}>PREFERENCIAL</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.itemNome}>{item.nome}</Text>
                  <Text style={styles.itemServico}>{item.servico}</Text>
                  {!!item.observacao && (
                    <Text style={styles.itemObs}>Obs: {item.observacao}</Text>
                  )}
                </View>

                <View style={{ alignItems: 'flex-end' }}>
                  <View
                    style={[
                      styles.badge,
                      item.status === 'Atendendo' ? styles.badgeAtendendo : styles.badgeAguardando,
                    ]}
                  >
                    <Text style={styles.badgeTexto}>{item.status}</Text>
                  </View>
                  {item.status === 'Aguardando' && posicaoNaFila > 0 && (
                    <Text style={styles.ordemTexto}>
                      {posicaoNaFila}º na fila • {formatarTempoEspera(posicaoNaFila - 1)}
                    </Text>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

// ----------------------------------------------------------------------------
// 2. TELA DE RETIRADA DE SENHA (Nova Senha + Preferencial + Assunto Rápido)
// ----------------------------------------------------------------------------
function NovaSenhaScreen({ navigation, onSenhaCriada }) {
  const [nome, setNome] = useState('');
  const [servico, setServico] = useState(SERVICOS_DISPONIVEIS[0].nome);
  const [observacao, setObservacao] = useState('');
  const [enviando, setEnviando] = useState(false);

  const handleCriarSenha = async () => {
    const nomeLimpo = nome.trim();
    if (!nomeLimpo) {
      Alert.alert('Atenção', 'Informe seu nome ou apelido para retirar a senha.');
      return;
    }

    setEnviando(true);
    try {
      const response = await axios.post(`${API_URL}/fila`, {
        nome: nomeLimpo,
        servico,
        observacao: observacao.trim(),
      });
      const novaSenha = response.data;
      setNome('');
      setObservacao('');
      setServico(SERVICOS_DISPONIVEIS[0].nome);
      await onSenhaCriada(novaSenha);
      Alert.alert('Senha Gerada!', `Seu código é ${novaSenha.numero}.`, [
        {
          text: 'Acompanhar Minha Senha',
          onPress: () => navigation.navigate('MinhaSenha'),
        },
      ]);
    } catch (error) {
      const msg =
        error?.response?.data?.erro ||
        'Não foi possível conectar ao servidor. Verifique se o backend está rodando.';
      Alert.alert('Erro ao retirar senha', msg);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.titulo}>Retirar Senha</Text>
      <Text style={styles.subtituloTopo}>
        Escolha o atendimento (incluindo Preferencial) e gere seu ticket
      </Text>

      <View style={styles.cardForm}>
        <Text style={styles.label}>Seu nome ou apelido</Text>
        <TextInput
          style={styles.input}
          placeholder="Ex: Luka Sanches"
          placeholderTextColor="#94a3b8"
          value={nome}
          onChangeText={setNome}
        />

        <Text style={styles.label}>Tipo de atendimento</Text>
        <View style={{ gap: 10, marginBottom: 14 }}>
          {SERVICOS_DISPONIVEIS.map((opcao) => {
            const selecionado = servico === opcao.nome;
            const ehPref = opcao.nome === 'Preferencial';
            return (
              <TouchableOpacity
                key={opcao.nome}
                style={[
                  styles.opcaoCard,
                  selecionado && (ehPref ? styles.opcaoCardPreferencial : styles.opcaoCardSelecionado),
                ]}
                onPress={() => setServico(opcao.nome)}
              >
                <Text
                  style={[
                    styles.opcaoTitulo,
                    selecionado && { color: ehPref ? '#6d28d9' : '#1d4ed8' },
                  ]}
                >
                  {opcao.nome}
                </Text>
                <Text style={styles.opcaoDescricao}>{opcao.descricao}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Assunto / Observação (opcional)</Text>
        <TextInput
          style={styles.input}
          placeholder="Ex: Retirar documento ou dúvida rápida"
          placeholderTextColor="#94a3b8"
          value={observacao}
          onChangeText={setObservacao}
        />

        <TouchableOpacity
          style={[styles.btnPrimario, enviando && { opacity: 0.7 }]}
          onPress={handleCriarSenha}
          disabled={enviando}
        >
          <Text style={styles.btnPrimarioTexto}>
            {enviando ? 'Gerando senha...' : 'Confirmar e Gerar Senha'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

// ----------------------------------------------------------------------------
// 3. TELA "MINHA SENHA" (Acompanhamento Interativo: PUT e DELETE)
// ----------------------------------------------------------------------------
function MinhaSenhaScreen({ navigation, minhaSenhaId, fila, onLimparMinhaSenha, onAtualizar }) {
  const senhaAtual = fila.find((item) => item.id === minhaSenhaId) || null;
  const statusAnteriorRef = useRef(null);

  const [editando, setEditando] = useState(false);
  const [nomeEdit, setNomeEdit] = useState('');
  const [servicoEdit, setServicoEdit] = useState(SERVICOS_DISPONIVEIS[0].nome);
  const [obsEdit, setObsEdit] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (senhaAtual) {
      setNomeEdit(senhaAtual.nome);
      setServicoEdit(senhaAtual.servico);
      setObsEdit(senhaAtual.observacao || '');

      if (
        statusAnteriorRef.current === 'Aguardando' &&
        senhaAtual.status === 'Atendendo'
      ) {
        Vibration.vibrate([0, 300, 150, 300]);
        Alert.alert(
          'É a sua vez!',
          `A senha ${senhaAtual.numero} (${senhaAtual.nome}) foi chamada para atendimento!`
        );
      }
      statusAnteriorRef.current = senhaAtual.status;
    } else {
      statusAnteriorRef.current = null;
    }
  }, [senhaAtual]);

  const aguardandoOrdenados = fila.filter((item) => item.status === 'Aguardando');
  const indiceNaFila = senhaAtual
    ? aguardandoOrdenados.findIndex((item) => item.id === senhaAtual.id)
    : -1;
  const pessoasNaFrente = indiceNaFila >= 0 ? indiceNaFila : 0;

  const handleSalvarEdicao = async () => {
    const nomeLimpo = nomeEdit.trim();
    if (!nomeLimpo || !servicoEdit.trim()) {
      Alert.alert('Atenção', 'Nome e serviço não podem ficar vazios.');
      return;
    }

    setSalvando(true);
    try {
      await axios.put(`${API_URL}/fila/${senhaAtual.id}`, {
        nome: nomeLimpo,
        servico: servicoEdit,
        observacao: obsEdit.trim(),
      });
      setEditando(false);
      await onAtualizar();
      Alert.alert('Sucesso', 'Dados da sua senha foram atualizados.');
    } catch (error) {
      const msg = error?.response?.data?.erro || 'Não foi possível atualizar a senha.';
      Alert.alert('Erro', msg);
    } finally {
      setSalvando(false);
    }
  };

  const handleCancelarSenha = () => {
    if (!senhaAtual) return;
    Alert.alert(
      'Cancelar senha',
      `Deseja realmente desistir da senha ${senhaAtual.numero}?`,
      [
        { text: 'Não', style: 'cancel' },
        {
          text: 'Sim, cancelar',
          style: 'destructive',
          onPress: async () => {
            try {
              await axios.delete(`${API_URL}/fila/${senhaAtual.id}`);
              setEditando(false);
              onLimparMinhaSenha();
              await onAtualizar();
              Alert.alert('Cancelada', 'Sua senha foi removida da fila.');
            } catch (error) {
              const msg = error?.response?.data?.erro || 'Não foi possível cancelar a senha.';
              Alert.alert('Erro', msg);
            }
          },
        },
      ]
    );
  };

  const sendoAtendido = senhaAtual?.status === 'Atendendo';

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.titulo}>Minha Senha</Text>
      <Text style={styles.subtituloTopo}>Acompanhe sua posição em tempo real</Text>

      {!senhaAtual ? (
        <View style={styles.cardForm}>
          <Text style={styles.textoVazio}>
            Você não tem nenhuma senha ativa neste aparelho no momento.
          </Text>
          <TouchableOpacity
            style={styles.btnPrimario}
            onPress={() => navigation.navigate('NovaSenha')}
          >
            <Text style={styles.btnPrimarioTexto}>Retirar Nova Senha</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[styles.ticketCard, sendoAtendido && styles.ticketCardAtendendo]}>
          {sendoAtendido && (
            <View style={styles.bannerSuaVez}>
              <Text style={styles.bannerSuaVezTexto}>
                É A SUA VEZ! DIRIJA-SE AO BALCÃO
              </Text>
            </View>
          )}

          <Text style={styles.ticketLabel}>SEU CÓDIGO DIGITAL</Text>
          <Text style={[styles.ticketNumero, sendoAtendido && { color: '#15803d' }]}>
            {senhaAtual.numero}
          </Text>

          <View
            style={[
              styles.badge,
              sendoAtendido ? styles.badgeAtendendo : styles.badgeAguardando,
              { alignSelf: 'center', marginBottom: 16 },
            ]}
          >
            <Text style={styles.badgeTexto}>{senhaAtual.status}</Text>
          </View>

          {!editando ? (
            <>
              <View style={styles.infoBox}>
                <Text style={styles.ticketInfo}>
                  <Text style={{ fontWeight: 'bold' }}>Nome:</Text> {senhaAtual.nome}
                </Text>
                <Text style={styles.ticketInfo}>
                  <Text style={{ fontWeight: 'bold' }}>Atendimento:</Text> {senhaAtual.servico}
                </Text>
                {!!senhaAtual.observacao && (
                  <Text style={styles.ticketInfo}>
                    <Text style={{ fontWeight: 'bold' }}>Assunto:</Text> {senhaAtual.observacao}
                  </Text>
                )}
                <Text style={styles.ticketInfo}>
                  <Text style={{ fontWeight: 'bold' }}>Pessoas na sua frente:</Text>{' '}
                  {sendoAtendido ? '0 (Você está sendo atendido!)' : pessoasNaFrente}
                </Text>
                {!sendoAtendido && (
                  <Text style={styles.ticketInfo}>
                    <Text style={{ fontWeight: 'bold' }}>Previsão:</Text>{' '}
                    {formatarTempoEspera(pessoasNaFrente)}
                  </Text>
                )}
              </View>

              <View style={styles.botoesLinha}>
                <TouchableOpacity
                  style={[styles.btnSecundario, { flex: 1 }]}
                  onPress={() => setEditando(true)}
                >
                  <Text style={styles.btnSecundarioTexto}>Editar Dados</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btnPerigo, { flex: 1 }]}
                  onPress={handleCancelarSenha}
                >
                  <Text style={styles.btnPerigoTexto}>Desistir / Cancelar</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={{ marginTop: 8 }}>
              <Text style={styles.label}>Editar nome</Text>
              <TextInput
                style={styles.input}
                value={nomeEdit}
                onChangeText={setNomeEdit}
                placeholder="Nome"
              />

              <Text style={styles.label}>Editar tipo de atendimento</Text>
              <View style={styles.chipsContainer}>
                {SERVICOS_DISPONIVEIS.map((opcao) => {
                  const selecionado = servicoEdit === opcao.nome;
                  return (
                    <TouchableOpacity
                      key={opcao.nome}
                      style={[styles.chip, selecionado && styles.chipSelecionado]}
                      onPress={() => setServicoEdit(opcao.nome)}
                    >
                      <Text style={[styles.chipTexto, selecionado && styles.chipTextoSelecionado]}>
                        {opcao.nome}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Editar assunto / observação</Text>
              <TextInput
                style={styles.input}
                value={obsEdit}
                onChangeText={setObsEdit}
                placeholder="Assunto ou observação"
              />

              <View style={styles.botoesLinha}>
                <TouchableOpacity
                  style={[styles.btnSecundario, { flex: 1 }]}
                  onPress={() => {
                    setEditando(false);
                    setNomeEdit(senhaAtual.nome);
                    setServicoEdit(senhaAtual.servico);
                    setObsEdit(senhaAtual.observacao || '');
                  }}
                >
                  <Text style={styles.btnSecundarioTexto}>Voltar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btnSucesso, { flex: 1 }]}
                  onPress={handleSalvarEdicao}
                  disabled={salvando}
                >
                  <Text style={styles.btnPrimarioTexto}>
                    {salvando ? 'Salvando...' : 'Salvar'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}

// ----------------------------------------------------------------------------
// 4. TELA DE GERENCIAMENTO / ATENDENTE (Chamar Próximo + Chamar Preferencial)
// ----------------------------------------------------------------------------
function AtendenteScreen({ fila, historico, atendimentoAtual, onAtualizar }) {
  const aguardando = fila.filter((item) => item.status === 'Aguardando');
  const proximaSenha = aguardando[0] || null;
  const proximoPreferencial =
    aguardando.find((item) => item.servico === 'Preferencial') || null;
  const totalPreferenciais = aguardando.filter((item) => item.servico === 'Preferencial').length;

  const alterarStatus = async (id, novoStatus) => {
    if (!id) return;
    try {
      await axios.patch(`${API_URL}/fila/${id}/status`, { status: novoStatus });
      await onAtualizar();
    } catch (error) {
      const msg = error?.response?.data?.erro || 'Erro ao alterar status da senha.';
      Alert.alert('Erro', msg);
    }
  };

  const removerSenha = async (id) => {
    try {
      await axios.delete(`${API_URL}/fila/${id}`);
      await onAtualizar();
    } catch (error) {
      const msg = error?.response?.data?.erro || 'Erro ao remover senha.';
      Alert.alert('Erro', msg);
    }
  };

  const limparHistorico = () => {
    Alert.alert(
      'Limpar histórico',
      'Deseja apagar todos os registros de senhas já finalizadas?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Limpar',
          style: 'destructive',
          onPress: async () => {
            try {
              await axios.delete(`${API_URL}/fila/historico`);
              await onAtualizar();
            } catch (error) {
              Alert.alert('Erro', 'Não foi possível limpar o histórico.');
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.titulo}>Painel do Atendente</Text>
      <Text style={styles.subtituloTopo}>Controle do balcão e chamada preferencial</Text>

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statValor}>{aguardando.length}</Text>
          <Text style={styles.statLabel}>Na Fila</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statValor, { color: '#7c3aed' }]}>{totalPreferenciais}</Text>
          <Text style={styles.statLabel}>Preferenciais</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statValor, { color: '#16a34a' }]}>{historico.length}</Text>
          <Text style={styles.statLabel}>Concluídos</Text>
        </View>
      </View>

      <View style={styles.cardForm}>
        <Text style={styles.secaoTitulo}>Chamada de Senhas</Text>

        <View style={styles.botoesLinha}>
          <TouchableOpacity
            style={[styles.btnPrimario, { flex: 1 }, !proximaSenha && styles.btnDesabilitado]}
            disabled={!proximaSenha}
            onPress={() => alterarStatus(proximaSenha?.id, 'Atendendo')}
          >
            <Text style={styles.btnPrimarioTexto}>
              {proximaSenha ? `Chamar ${proximaSenha.numero}` : 'Sem Próximo'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btnPreferencial, { flex: 1 }, !proximoPreferencial && styles.btnDesabilitado]}
            disabled={!proximoPreferencial}
            onPress={() => alterarStatus(proximoPreferencial?.id, 'Atendendo')}
          >
            <Text style={styles.btnPrimarioTexto}>
              {proximoPreferencial ? `Preferencial ${proximoPreferencial.numero}` : 'Sem Preferencial'}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[
            styles.btnSucesso,
            { marginTop: 10 },
            !atendimentoAtual && styles.btnDesabilitado,
          ]}
          disabled={!atendimentoAtual}
          onPress={() => alterarStatus(atendimentoAtual?.id, 'Finalizado')}
        >
          <Text style={styles.btnPrimarioTexto}>
            {atendimentoAtual
              ? `Concluir Atendimento (${atendimentoAtual.numero})`
              : 'Ninguém em Atendimento'}
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.secaoTitulo}>Senhas Ativas ({fila.length})</Text>
      {fila.length === 0 ? (
        <Text style={styles.textoVazio}>Nenhuma senha ativa no momento.</Text>
      ) : (
        fila.map((item) => (
          <View key={item.id} style={styles.cardItem}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.itemNumero}>
                {item.numero} • {item.status}
              </Text>
              <Text style={styles.itemNome}>
                {item.nome} ({item.servico})
              </Text>
              {!!item.observacao && (
                <Text style={styles.itemObs}>Assunto: {item.observacao}</Text>
              )}
            </View>
            <View style={styles.acoesRow}>
              {item.status === 'Aguardando' && (
                <TouchableOpacity
                  style={styles.btnMiniAzul}
                  onPress={() => alterarStatus(item.id, 'Atendendo')}
                >
                  <Text style={styles.btnMiniTexto}>Chamar</Text>
                </TouchableOpacity>
              )}
              {item.status === 'Atendendo' && (
                <TouchableOpacity
                  style={styles.btnMiniVerde}
                  onPress={() => alterarStatus(item.id, 'Finalizado')}
                >
                  <Text style={styles.btnMiniTexto}>Concluir</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.btnMiniVermelho}
                onPress={() => removerSenha(item.id)}
              >
                <Text style={styles.btnMiniTexto}>X</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      <View style={[styles.headerRow, { marginTop: 16 }]}>
        <Text style={styles.secaoTitulo}>
          Histórico de Finalizados ({historico.length})
        </Text>
        {historico.length > 0 && (
          <TouchableOpacity style={styles.btnSecundarioSmall} onPress={limparHistorico}>
            <Text style={styles.btnSecundarioTexto}>Limpar Histórico</Text>
          </TouchableOpacity>
        )}
      </View>

      {historico.length === 0 ? (
        <Text style={styles.textoVazio}>Nenhum atendimento finalizado ainda.</Text>
      ) : (
        historico.map((item) => (
          <View key={item.id} style={[styles.cardItem, { opacity: 0.85 }]}>
            <View>
              <Text style={styles.itemNumero}>{item.numero}</Text>
              <Text style={styles.itemNome}>
                {item.nome} • {item.servico}
              </Text>
            </View>
            <View style={[styles.badge, styles.badgeFinalizado]}>
              <Text style={styles.badgeTexto}>Finalizado</Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

// ----------------------------------------------------------------------------
// COMPONENTE PRINCIPAL
// ----------------------------------------------------------------------------
export default function App() {
  const [fila, setFila] = useState([]);
  const [historico, setHistorico] = useState([]);
  const [atendimentoAtual, setAtendimentoAtual] = useState(null);
  const [minhaSenhaId, setMinhaSenhaId] = useState(null);
  const [carregando, setCarregando] = useState(true);

  const carregarDados = useCallback(async () => {
    try {
      const [resFila, resTodas, resAtual] = await Promise.all([
        axios.get(`${API_URL}/fila`),
        axios.get(`${API_URL}/fila?incluirFinalizados=true`),
        axios.get(`${API_URL}/fila/atual`),
      ]);

      setFila(Array.isArray(resFila.data) ? resFila.data : []);
      const todas = Array.isArray(resTodas.data) ? resTodas.data : [];
      setHistorico(todas.filter((item) => item.status === 'Finalizado').reverse());
      setAtendimentoAtual(resAtual.data || null);
    } catch (error) {
      console.error('Erro ao carregar dados da fila:', error.message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregarDados();
    const intervalo = setInterval(carregarDados, 3000);
    return () => clearInterval(intervalo);
  }, [carregarDados]);

  const handleSenhaCriada = async (novaSenha) => {
    if (novaSenha && novaSenha.id) {
      setMinhaSenhaId(novaSenha.id);
    }
    await carregarDados();
  };

  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#2563eb',
          tabBarInactiveTintColor: '#64748b',
        }}
      >
        <Tab.Screen name="Painel" options={{ title: 'Painel' }}>
          {(props) => (
            <PainelFilaScreen
              {...props}
              fila={fila}
              atendimentoAtual={atendimentoAtual}
              carregando={carregando}
              onAtualizar={carregarDados}
            />
          )}
        </Tab.Screen>

        <Tab.Screen name="NovaSenha" options={{ title: 'Nova Senha' }}>
          {(props) => <NovaSenhaScreen {...props} onSenhaCriada={handleSenhaCriada} />}
        </Tab.Screen>

        <Tab.Screen name="MinhaSenha" options={{ title: 'Minha Senha' }}>
          {(props) => (
            <MinhaSenhaScreen
              {...props}
              minhaSenhaId={minhaSenhaId}
              fila={fila}
              onLimparMinhaSenha={() => setMinhaSenhaId(null)}
              onAtualizar={carregarDados}
            />
          )}
        </Tab.Screen>

        <Tab.Screen name="Atendente" options={{ title: 'Atendente' }}>
          {(props) => (
            <AtendenteScreen
              {...props}
              fila={fila}
              historico={historico}
              atendimentoAtual={atendimentoAtual}
              onAtualizar={carregarDados}
            />
          )}
        </Tab.Screen>
      </Tab.Navigator>
    </NavigationContainer>
  );
}

// ----------------------------------------------------------------------------
// ESTILOS
// ----------------------------------------------------------------------------
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    paddingTop: 48,
    paddingHorizontal: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  titulo: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  subtituloTopo: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 12,
  },
  secaoTitulo: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1e293b',
    marginBottom: 8,
  },
  painelAtual: {
    backgroundColor: '#1d4ed8',
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
    marginBottom: 12,
  },
  painelLabel: {
    color: '#bfdbfe',
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 0.8,
  },
  senhaDestaque: {
    color: '#ffffff',
    fontSize: 38,
    fontWeight: 'bold',
    marginVertical: 4,
  },
  nomeDestaque: {
    color: '#e0e7ff',
    fontSize: 15,
    fontWeight: '600',
  },
  obsDestaque: {
    color: '#dbeafe',
    fontSize: 13,
    marginTop: 4,
    fontStyle: 'italic',
  },
  semAtendimento: {
    color: '#dbeafe',
    fontSize: 15,
    marginTop: 8,
    textAlign: 'center',
  },
  resumoCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    elevation: 2,
  },
  resumoTitulo: {
    fontSize: 12,
    color: '#64748b',
  },
  resumoValor: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  resumoTempo: {
    fontSize: 12,
    color: '#2563eb',
    fontWeight: '600',
    marginTop: 2,
  },
  inputBusca: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0f172a',
    marginBottom: 10,
  },
  filtrosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  filtroChip: {
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 16,
    backgroundColor: '#e2e8f0',
  },
  filtroChipAtivo: {
    backgroundColor: '#1d4ed8',
  },
  filtroChipTexto: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
  },
  filtroChipTextoAtivo: {
    color: '#ffffff',
  },
  cardForm: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    padding: 11,
    fontSize: 15,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
    marginBottom: 14,
  },
  opcaoCard: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#f8fafc',
  },
  opcaoCardSelecionado: {
    borderColor: '#2563eb',
    backgroundColor: '#eff6ff',
  },
  opcaoCardPreferencial: {
    borderColor: '#7c3aed',
    backgroundColor: '#f5f3ff',
  },
  opcaoTitulo: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1e293b',
  },
  opcaoDescricao: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#e2e8f0',
  },
  chipSelecionado: {
    backgroundColor: '#2563eb',
  },
  chipTexto: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  chipTextoSelecionado: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  btnPrimario: {
    backgroundColor: '#ea580c',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPreferencial: {
    backgroundColor: '#7c3aed',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimarioTexto: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
    textAlign: 'center',
  },
  btnSucesso: {
    backgroundColor: '#16a34a',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecundario: {
    backgroundColor: '#e2e8f0',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecundarioSmall: {
    backgroundColor: '#e2e8f0',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  btnSecundarioTexto: {
    color: '#1e293b',
    fontWeight: '600',
    fontSize: 13,
  },
  btnPerigo: {
    backgroundColor: '#dc2626',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPerigoTexto: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  btnDesabilitado: {
    backgroundColor: '#94a3b8',
  },
  botoesLinha: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  cardItem: {
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 13,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 1,
  },
  cardPreferencial: {
    borderLeftWidth: 4,
    borderLeftColor: '#7c3aed',
  },
  itemNumero: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#1d4ed8',
  },
  badgePreferencial: {
    backgroundColor: '#ede9fe',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgePreferencialTexto: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#6d28d9',
  },
  itemNome: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
    marginTop: 2,
  },
  itemServico: {
    fontSize: 13,
    color: '#64748b',
  },
  itemObs: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
    fontStyle: 'italic',
  },
  ordemTexto: {
    fontSize: 11,
    color: '#475569',
    marginTop: 4,
  },
  badge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  badgeAguardando: {
    backgroundColor: '#fef3c7',
  },
  badgeAtendendo: {
    backgroundColor: '#dcfce7',
  },
  badgeFinalizado: {
    backgroundColor: '#e2e8f0',
  },
  badgeTexto: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  ticketCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 20,
    elevation: 2,
  },
  ticketCardAtendendo: {
    borderWidth: 2,
    borderColor: '#16a34a',
    backgroundColor: '#f0fdf4',
  },
  bannerSuaVez: {
    backgroundColor: '#16a34a',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  bannerSuaVezTexto: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
    textAlign: 'center',
  },
  ticketLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#64748b',
    textAlign: 'center',
  },
  ticketNumero: {
    fontSize: 42,
    fontWeight: 'bold',
    color: '#1d4ed8',
    textAlign: 'center',
    marginVertical: 6,
  },
  infoBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  ticketInfo: {
    fontSize: 15,
    color: '#1e293b',
    marginBottom: 6,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    elevation: 1,
  },
  statValor: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1d4ed8',
  },
  statLabel: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  acoesRow: {
    flexDirection: 'row',
    gap: 6,
  },
  btnMiniAzul: {
    backgroundColor: '#2563eb',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  btnMiniVerde: {
    backgroundColor: '#16a34a',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  btnMiniVermelho: {
    backgroundColor: '#dc2626',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  btnMiniTexto: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  textoVazio: {
    textAlign: 'center',
    color: '#64748b',
    fontSize: 14,
    marginVertical: 14,
  },
});