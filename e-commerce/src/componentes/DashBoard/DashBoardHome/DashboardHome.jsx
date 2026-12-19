import { useState, useEffect } from "react";
import "bootstrap/dist/css/bootstrap.min.css";

// Importação do estilo modularizado e ergonômico
import styles from "./css/dashboard.module.css";

import { getPedidosStats, getPedidosInfo } from "../../../services/pedidoService";
import { getUsuarios } from "../../../services/userService";
import { buscarProdutosAdmin } from "../../../services/produtoService";

// Produtos com este estoque (ou menos) entram no aviso de estoque baixo
const LIMITE_ESTOQUE_BAIXO = 5;
const QUARENTA_E_OITO_HORAS = 48 * 60 * 60 * 1000;

// Liga cada valor guardado no banco ao texto e à cor do selo
const statusEntregaMap = {
    Preparando: { label: "Preparando", className: styles.badgeWarning },
    Enviado: { label: "Enviado", className: styles.badgeWarning },
    EmTransito: { label: "Em trânsito", className: styles.badgeWarning },
    Entregue: { label: "Entregue", className: styles.badgeSuccess },
    Devolvido: { label: "Devolvido", className: styles.badgeDanger },
};

const statusPagamentoMap = {
    Aprovado: { label: "Pago", className: styles.badgeSuccess },
    Pendente: { label: "Aguardando pagamento", className: styles.badgeWarning },
    Recusado: { label: "Recusado", className: styles.badgeDanger },
    Estornado: { label: "Estornado", className: styles.badgeDanger },
};

const formatarMoeda = (valor) =>
    Number(valor ?? 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
    });

// Versão sem centavos, para caber em cima das barras do gráfico
const formatarMoedaCurta = (valor) =>
    Number(valor ?? 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
        maximumFractionDigits: 0,
    });

const plural = (quantidade, singular, pluralTexto) =>
    `${quantidade} ${quantidade === 1 ? singular : pluralTexto}`;

// Dia no formato AAAA-MM-DD usando o fuso do navegador (evita o erro de "dia anterior")
const chaveDoDia = (data) =>
    `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;

// Os 7 últimos dias, do mais antigo para hoje
const ultimosSeteDias = () => {
    const dias = [];

    for (let i = 6; i >= 0; i--) {
        const dia = new Date();
        dia.setHours(0, 0, 0, 0);
        dia.setDate(dia.getDate() - i);
        dias.push(dia);
    }

    return dias;
};

// Selo reutilizável: se o valor não estiver no mapa, mostra o texto cru
const Selo = ({ valor, mapa }) => {
    const item = mapa[valor] ?? { label: valor || "—", className: "" };

    return <span className={`${item.className} badge`}>{item.label}</span>;
};

const Dashboard = () => {
    const [stats, setStats] = useState(null);
    const [totalUsuarios, setTotalUsuarios] = useState(0);
    const [produtos, setProdutos] = useState([]);
    const [pedidos, setPedidos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        async function fetchData() {
            try {
                await Promise.all([
                    getPedidosStats().then((data) => setStats(data.stats)),
                    getUsuarios().then((data) => setTotalUsuarios(data?.length ?? 0)),
                    buscarProdutosAdmin().then((data) => setProdutos(data ?? [])),
                    getPedidosInfo().then((data) => setPedidos(data.info ?? [])),
                ]);
            } catch (error) {
                setError(error);
            } finally {
                setLoading(false);
            }
        }

        fetchData();
    }, []);

    if (loading) {
        return (
            <div className={`${styles.containerDashboard} container-fluid py-4`}>
                <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status">
                        <span className="visually-hidden">Carregando...</span>
                    </div>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className={`${styles.containerDashboard} container-fluid py-4`}>
                <div className="alert alert-danger" role="alert">
                    Erro ao carregar dados do dashboard.
                </div>
            </div>
        );
    }

    // ---------- Produtos ----------
    const produtosAtivos = produtos.filter((p) => p.Ativo);

    const estoqueBaixo = produtosAtivos
        .filter((p) => p.Estoque <= LIMITE_ESTOQUE_BAIXO)
        .sort((a, b) => a.Estoque - b.Estoque);

    const semImagem = produtosAtivos.filter((p) => !p.Imagem).length;

    // ---------- Pedidos ----------
    // 5 pedidos mais novos (a cópia evita alterar o estado original)
    const pedidosRecentes = [...pedidos]
        .sort((a, b) => new Date(b.DataPedido) - new Date(a.DataPedido))
        .slice(0, 5);

    // Quantos pedidos há em cada etapa de entrega
    const pedidosPorStatus = Object.keys(statusEntregaMap).map((chave) => ({
        chave,
        total: pedidos.filter((p) => p.StatusEntrega === chave).length,
    }));

    // ---------- Gráfico: vendas pagas dos últimos 7 dias ----------
    const vendasPorDia = ultimosSeteDias().map((dia) => {
        const chave = chaveDoDia(dia);

        const total = pedidos
            .filter(
                (p) =>
                    p.StatusPagamento === "Aprovado" &&
                    chaveDoDia(new Date(p.DataPedido)) === chave
            )
            .reduce((soma, p) => soma + Number(p.Total), 0);

        return {
            chave,
            total,
            rotulo: dia.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
        };
    });

    const maiorVenda = Math.max(...vendasPorDia.map((d) => d.total), 0);

    // ---------- Alertas ----------
    const aguardandoPagamento = Number(stats?.AguardandoPagamento ?? 0);
    const paraEnviar = Number(stats?.ParaEnviar ?? 0);

    const agora = Date.now();
    const pagamentoAtrasado = pedidos.filter(
        (p) =>
            p.StatusPagamento === "Pendente" &&
            agora - new Date(p.DataPedido).getTime() > QUARENTA_E_OITO_HORAS
    ).length;

    const alertas = [];

    if (pagamentoAtrasado > 0) {
        alertas.push({
            tipo: "danger",
            texto: `${plural(pagamentoAtrasado, "pedido aguarda", "pedidos aguardam")} pagamento há mais de 48h`,
        });
    }

    if (aguardandoPagamento > 0) {
        alertas.push({
            tipo: "warning",
            texto: plural(aguardandoPagamento, "pedido aguardando pagamento", "pedidos aguardando pagamento"),
        });
    }

    if (paraEnviar > 0) {
        alertas.push({
            tipo: "warning",
            texto: plural(paraEnviar, "pedido pago aguardando envio", "pedidos pagos aguardando envio"),
        });
    }

    if (estoqueBaixo.length > 0) {
        alertas.push({
            tipo: "warning",
            texto: `${plural(estoqueBaixo.length, "produto com estoque baixo", "produtos com estoque baixo")} (${LIMITE_ESTOQUE_BAIXO} ou menos)`,
        });
    }

    if (semImagem > 0) {
        alertas.push({
            tipo: "warning",
            texto: plural(semImagem, "produto ativo sem imagem", "produtos ativos sem imagem"),
        });
    }

    return (
        <div className={`${styles.containerDashboard} container-fluid py-4`}>

            {/* ===== CARDS TOPO ===== */}
            <div className="row g-4 mb-4">
                <div className="col-md-3">
                    <div className={`${styles.cardCustom} card`}>
                        <div className="card-body">
                            <h6 className={styles.textMutedCustom}>Vendas</h6>
                            <h3 className={`${styles.textMainCustom} fw-bold m-0`}>
                                {formatarMoeda(stats?.TotalVendas)}
                            </h3>
                        </div>
                    </div>
                </div>

                <div className="col-md-3">
                    <div className={`${styles.cardCustom} card`}>
                        <div className="card-body">
                            <h6 className={styles.textMutedCustom}>Pedidos</h6>
                            <h3 className={`${styles.textMainCustom} fw-bold m-0`}>
                                {stats?.TotalPedidos ?? 0}
                            </h3>
                        </div>
                    </div>
                </div>

                <div className="col-md-3">
                    <div className={`${styles.cardCustom} card`}>
                        <div className="card-body">
                            <h6 className={styles.textMutedCustom}>Usuários</h6>
                            <h3 className={`${styles.textMainCustom} fw-bold m-0`}>{totalUsuarios}</h3>
                        </div>
                    </div>
                </div>

                <div className="col-md-3">
                    <div className={`${styles.cardCustom} card`}>
                        <div className="card-body">
                            <h6 className={styles.textMutedCustom}>Produtos ativos</h6>
                            <h3 className={`${styles.textMainCustom} fw-bold m-0`}>{produtosAtivos.length}</h3>
                        </div>
                    </div>
                </div>
            </div>

            {/* ===== GRÁFICO + ESTOQUE BAIXO ===== */}
            <div className="row g-4 mb-4">
                <div className="col-lg-8">
                    <div className={`${styles.cardCustom} card h-100`}>
                        <div className={`${styles.cardHeaderCustom} card-header`}>
                            Vendas pagas nos últimos 7 dias
                        </div>
                        <div className="card-body">
                            {maiorVenda === 0 ? (
                                <div
                                    className="d-flex align-items-center justify-content-center"
                                    style={{ height: 190 }}
                                >
                                    <span className={styles.textMutedCustom}>
                                        Nenhuma venda paga nos últimos 7 dias.
                                    </span>
                                </div>
                            ) : (
                                <div className="d-flex align-items-end gap-2">
                                    {vendasPorDia.map((dia) => (
                                        <div
                                            key={dia.chave}
                                            className="flex-fill text-center"
                                            style={{ minWidth: 0 }}
                                            title={`${dia.rotulo}: ${formatarMoeda(dia.total)}`}
                                        >
                                            <div
                                                className="d-flex flex-column justify-content-end align-items-center"
                                                style={{ height: 170 }}
                                            >
                                                {dia.total > 0 && (
                                                    <small
                                                        className={styles.textMainCustom}
                                                        style={{ fontSize: "0.7rem", marginBottom: 4 }}
                                                    >
                                                        {formatarMoedaCurta(dia.total)}
                                                    </small>
                                                )}
                                                <div
                                                    style={{
                                                        width: "100%",
                                                        maxWidth: 52,
                                                        height: `${(dia.total / maiorVenda) * 80}%`,
                                                        minHeight: dia.total > 0 ? 4 : 0,
                                                        background: "var(--primary-color)",
                                                        borderRadius: "4px 4px 0 0",
                                                    }}
                                                />
                                            </div>
                                            <div
                                                className={styles.textMutedCustom}
                                                style={{
                                                    borderTop: "1px solid var(--border-color)",
                                                    paddingTop: 6,
                                                }}
                                            >
                                                {dia.rotulo}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="col-lg-4">
                    <div className={`${styles.cardCustom} card h-100`}>
                        <div className={`${styles.cardHeaderCustom} card-header`}>
                            Estoque baixo
                        </div>

                        {estoqueBaixo.length === 0 ? (
                            <div className="card-body">
                                <span className={styles.textMutedCustom}>
                                    Nenhum produto com estoque baixo.
                                </span>
                            </div>
                        ) : (
                            <ul className="list-group list-group-flush bg-transparent">
                                {estoqueBaixo.slice(0, 5).map((produto) => (
                                    <li
                                        key={produto.Id}
                                        className={`${styles.listItemCustom} list-group-item d-flex justify-content-between align-items-center gap-2`}
                                    >
                                        <span className="text-truncate">{produto.Nome}</span>
                                        <span
                                            className={`${
                                                produto.Estoque === 0 ? styles.badgeDanger : styles.badgeWarning
                                            } badge flex-shrink-0`}
                                        >
                                            {produto.Estoque === 0 ? "Esgotado" : `${produto.Estoque} un.`}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </div>

            {/* ===== PEDIDOS RECENTES ===== */}
            <div className={`${styles.cardCustom} card mb-4`}>
                <div className={`${styles.cardHeaderCustom} card-header`}>
                    Pedidos recentes
                </div>

                <div className="table-responsive">
                    <table className={`${styles.tableCustom} table align-middle mb-0`}>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Cliente</th>
                                <th>Status do pedido</th>
                                <th>Pagamento</th>
                                <th>Total</th>
                                <th>Data</th>
                            </tr>
                        </thead>

                        <tbody>
                            {pedidosRecentes.map((pedido) => (
                                <tr key={pedido.PedidoId} className={styles.tableRowHover}>
                                    <td>{pedido.PedidoId}</td>
                                    <td>{pedido.UsuarioNome}</td>
                                    <td>
                                        <Selo valor={pedido.StatusEntrega} mapa={statusEntregaMap} />
                                    </td>
                                    <td>
                                        <Selo valor={pedido.StatusPagamento} mapa={statusPagamentoMap} />
                                    </td>
                                    <td>{formatarMoeda(pedido.Total)}</td>
                                    <td>{new Date(pedido.DataPedido).toLocaleDateString("pt-BR")}</td>
                                </tr>
                            ))}

                            {pedidosRecentes.length === 0 && (
                                <tr>
                                    <td colSpan="6" className="text-center py-4">
                                        Nenhum pedido encontrado.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ===== PEDIDOS POR STATUS + ALERTAS ===== */}
            <div className="row g-4">
                <div className="col-lg-6">
                    <div className={`${styles.cardCustom} card h-100`}>
                        <div className={`${styles.cardHeaderCustom} card-header`}>
                            Pedidos por status de entrega
                        </div>
                        <ul className="list-group list-group-flush bg-transparent">
                            {pedidosPorStatus.map((item) => (
                                <li
                                    key={item.chave}
                                    className={`${styles.listItemCustom} list-group-item d-flex justify-content-between align-items-center`}
                                >
                                    <Selo valor={item.chave} mapa={statusEntregaMap} />
                                    <span className="fw-bold">{item.total}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                <div className="col-lg-6">
                    <div className={`${styles.cardCustom} card h-100`}>
                        <div className={`${styles.cardHeaderCustom} card-header`}>
                            Alertas do sistema
                        </div>
                        <div className="card-body">
                            {alertas.length === 0 ? (
                                <span className={styles.textMutedCustom}>
                                    Nenhum alerta no momento.
                                </span>
                            ) : (
                                alertas.map((alerta, indice) => (
                                    <div
                                        key={alerta.texto}
                                        className={`${
                                            alerta.tipo === "danger"
                                                ? styles.alertDangerCustom
                                                : styles.alertWarningCustom
                                        } alert py-2 px-3 ${indice === alertas.length - 1 ? "mb-0" : "mb-2"}`}
                                    >
                                        ⚠ {alerta.texto}
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>

        </div>
    );
};

export default Dashboard;