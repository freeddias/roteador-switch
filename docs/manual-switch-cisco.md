# Manual e tutorial — Switch Cisco Business CBS350-24P-4X

Este texto ensina a usar o simulador e a explicar cada configuração. O aparelho representado é um switch gerenciável de 24 portas Gigabit com PoE+ e 4 portas 10 Gigabit (SFP+).

Endereço: http://localhost:3000/switch  
Usuário: `cisco`  
Senha: `cisco`

O roteador TP-Link continua em http://localhost:3000. Os dois programas sobem juntos com `npm start`.

## O que este sistema é

É a página web de um switch Cisco Business, não a tela de um roteador. O switch não “cria internet”. Ele liga aparelhos entre si, separa redes com VLAN e pode alimentar telefone e access point pelo cabo (PoE).

Nada disso mexe na placa de rede do computador. Ping e traceroute usam a conexão do PC; o resto é o laboratório virtual.

Dá para dizer assim: “O roteador entrega a internet. O switch organiza os cabos: quem fala com quem, em qual VLAN, e qual cabo fica de reserva.”

## Como a tela funciona

1. **Faixa azul.** Logo Cisco, modelo, nome do switch, o disquete, o idioma (PT/EN), o usuário e Sair.
2. **Menu da esquerda.** Grupos que abrem. A caixa **Pesquisar** filtra o nome da página.
3. **Área da direita.** Tabelas com Adicionar, Editar e Excluir. O botão da página é **Aplicar**.

Há dois arquivos de configuração, e essa é a diferença mais importante em relação ao roteador:

| Arquivo | O que é |
| --- | --- |
| Configuração em execução (running) | O que está valendo agora. **Aplicar** grava aqui. |
| Configuração de inicialização (startup) | O que volta depois de reiniciar. |

Quando as duas diferem, o **disquete** no alto pisca em laranja. Clicar nele abre **Copiar/Salvar configuração**: origem running, destino startup. Sem esse passo, um reinício sem a opção de salvar desfaz o que foi aplicado.

**Como explicar.** “Aplicar liga a mudança agora. Salvar no disquete é o que sobrevive ao reboot. No roteador da casa, Salvar já faz as duas coisas. No switch Cisco, são dois gestos.”

## O laboratório que já vem pronto

Antes de mudar qualquer coisa, olhe o **Painel**.

- Nome: `switch3c2180`. IP de gerência: **192.168.1.254**, na VLAN 1.
- 24 portas GE e 4 portas TE (10G). O desenho da frente usa verde para encaminhando, âmbar para bloqueio do STP, cinza para cabo solto e vermelho para porta desligada por erro.
- O raio nas portas 3, 4, 5 e 7 é PoE: telefone, telefone, access point e câmera. O orçamento é 195 W; o uso fica em torno de 48 W.
- STP está em RSTP. Este switch **não** é a bridge raiz. A raiz é o roteador do núcleo (`00:0A:F4:11:00:01`). **TE1** é a porta raiz. **GE24** é o segundo caminho até o mesmo roteador e fica Alternate/Discarding, de propósito, para não formar um loop.

**Como explicar.** “Dois cabos até o mesmo lugar formariam um círculo. O STP escolhe um e deixa o outro de prontidão. Se o cabo principal cair, o reserva passa a encaminhar.”

## Conceitos para explicar

| Ideia | Em uma frase |
| --- | --- |
| Porta de acesso | Sai sem etiqueta de VLAN. O PC nem sabe que VLAN existe. O PVID é a VLAN desse cabo. |
| Porta tronco | Leva várias VLANs no mesmo cabo. Uma vai sem etiqueta (a nativa); as outras vão com etiqueta 802.1Q. |
| VLAN 1 | A VLAN padrão. Não se apaga. No início, todas as portas estão nela. |
| VLAN de voz | No mesmo cabo do PC, o telefone usa uma VLAN com etiqueta e o PC continua na VLAN de dados. |
| PoE | Energia pelo cabo de rede. A classe do aparelho diz quantos watts ele pode pedir. |
| LAG / LACP | Junta duas ou mais portas num cabo lógico, para mais capacidade ou para não depender de um fio só. |
| MAC | O endereço de fábrica da placa. A tabela MAC diz “esse aparelho está neste cabo”. |
| 802.1X | Pede identidade antes de liberar a porta. Sem servidor RADIUS, deixe como está. |

## Mapa dos menus

| Grupo | Para que serve |
| --- | --- |
| Painel e Assistente | Visão geral e um caminho curto de primeira configuração |
| Status e estatísticas | Resumo, energia, uso das portas, contadores, espelhamento (SPAN), sFlow e log |
| Administração | Nome, usuários, tempo, arquivos, reinício, console, pilha, CDP, LLDP, ping |
| Gerenciamento de portas | Ligar porta, velocidade, erro, loop, LAG, PoE, economia, UDLD |
| Smartport | Atalho: “esta porta é um telefone”, “esta é um switch” |
| Gerenciamento de VLAN | Criar VLAN, modo da porta, matriz porta-VLAN, voz, GVRP |
| Spanning Tree | Ligar STP e ver quem é raiz, quem encaminha e quem bloqueia |
| Endereços MAC | Lista aprendida e endereços fixos |
| Multicast | IGMP Snooping, para TV e câmeras não inundarem todas as portas |
| Configuração IPv4 | IP de gerência, rotas e ARP. Não é a tabela de roteamento de um roteador de borda |
| Segurança | Limite de MACs, tempestade, 802.1X, RADIUS, DoS |
| Controle de acesso | Listas que permitem ou negam tráfego, e em qual porta valem |
| Qualidade de serviço | Filas, CoS, DSCP e limite de banda |
| SNMP | Consulta e avisos para um sistema de monitoramento |

# Tutorial — separar dados, voz e o cabo de subida

Cenário:

> Um escritório pequeno. Os PCs ficam na VLAN 10 (Dados). Os telefones IP ficam na VLAN 20 (Voz), no mesmo cabo do PC. O uplink de 10G para o roteador é a porta TE1 e precisa carregar as duas VLANs. A configuração tem de sobreviver a um reinício.

Siga na ordem. Cada etapa deixa a anterior de pé.

## 1. Entrar e ler o painel em voz alta

1. Abra http://localhost:3000/switch.
2. Usuário `cisco`, senha `cisco`, **Entrar**.
3. No **Painel**, aponte: 12 portas com link, CPU, PoE 48 W de 195 W, e o desenho da frente.
4. Aponte a porta 24 âmbar. Diga que ela está bloqueada pelo STP, não quebrada.

**Como explicar.** “Verde é caminho ativo. Âmbar é caminho de reserva. Cinza é cabo desconectado.”

## 2. Dar nome ao switch

1. **Administração → Configurações do sistema**.
2. Nome do host: `SW-ESCRITORIO`.
3. Local: `Sala tecnica`. Contato: o seu nome.
4. **Aplicar**.

O disquete fica laranja. A faixa avisa que a execução mudou.

**Como explicar.** “O nome ajuda quando há vários switches no CDP. Apliquei, mas ainda não gravei na inicialização. Se a energia cair agora, o nome antigo volta.”

## 3. Criar as duas VLANs

1. **Gerenciamento de VLAN → Configurações de VLAN**.
2. **Adicionar**. Tipo: VLAN única. ID `10`. Nome `Dados`. **Aplicar**.
3. **Adicionar** de novo. ID `20`. Nome `Voz`. **Aplicar**.
4. A tabela fica com 1, 10 e 20. A VLAN 1 não tem caixa de excluir.

**Como explicar.** “Criar a VLAN só abre o número. Nenhum cabo entrou nela ainda. É como criar uma sala vazia.”

## 4. Colocar o PC da recepção na VLAN de dados

A porta do exemplo é a **GE1** (já tem um PC ligado no laboratório).

1. **Gerenciamento de VLAN → Configurações de interface**.
2. Marque **GE1** e clique em **Editar**.
3. Modo: **Access**. VLAN nativa / PVID: **10**.
4. **Aplicar**.

**Como explicar.** “Access significa um cabo, uma VLAN, sem etiqueta. O computador manda quadro comum. O switch trata esse quadro como VLAN 10 por causa do PVID.”

Não use tronco numa porta de PC. O PC não entende a etiqueta e a rede “some”.

## 5. Transformar o uplink em tronco

TE1 é o cabo de 10G até o roteador do núcleo.

1. Na mesma página, **Configurações de interface**, marque **TE1** e **Editar**.
2. Modo: **Trunk**.
3. VLAN nativa / PVID: **1** (a nativa continua sendo a VLAN de gerência).
4. Deixe **Todas as VLANs no tronco** desmarcada, para o cabo levar só o que você listar.
5. Em **VLANs com tag**, escreva `10,20`.
6. **Aplicar**.

**Como explicar.** “Um cabo só sobe até o roteador, mas leva três redes. A VLAN 1 vai sem etiqueta. Dados e Voz vão com a etiqueta 802.1Q. O roteador do outro lado precisa aceitar as mesmas VLANs, senão ele descarta.”

Confira em **Porta para VLAN**: escolha a VLAN 10 e clique em **Ir**. TE1 deve aparecer como T (tagged) e GE1 como U (untagged).

## 6. Voz no mesmo cabo do telefone

As portas GE3 e GE4 já têm telefones Cisco no laboratório.

1. **Gerenciamento de VLAN → VLAN de voz**.
2. Ative o recurso. VLAN: **20**. CoS: **5** (é o valor usual de voz).
3. Marque a voz nas portas **GE3** e **GE4**.
4. **Aplicar**.

Se a GE3 ainda estiver em acesso na VLAN 1, o telefone usa a 20 com etiqueta e um PC nessa porta, se existir, continua na VLAN de dados da porta.

**Como explicar.** “Não puxo dois cabos. O telefone lê a VLAN de voz, fica na 20, e o que passa por ele sem etiqueta cai na VLAN de dados. CoS 5 pede fila melhor para a chamada não picotar.”

Atalho equivalente: **Smartport**, tipo “Telefone + Desktop”, VLAN de dados 10 e VLAN de voz 20. A macro liga a voz e o PortFast (Edge) de uma vez.

## 7. Mostrar o STP sem medo do âmbar

1. **Spanning Tree → Status e configurações globais**.
2. Leia: modo RSTP, prioridade 32768, “este switch é a raiz? Não”, porta raiz TE1.
3. Abra **Interface STP**. GE24 está Alternate / Discarding. TE1 está Root / Forwarding. GE1 está Designated / Forwarding.

**Como explicar.** “A raiz é o switch ou roteador com o menor identificador. O nosso perde para o núcleo, então nossa melhor saída é TE1. GE24 chega no mesmo núcleo e fica calada. Isso é proteção, não defeito.”

Para ver o efeito contrário, mude a prioridade para **0** e aplique. O switch vira raiz e GE24 passa a encaminhar. Depois volte para **32768** se quiser o laboratório original. Lembre do disquete.

## 8. Olhar o PoE antes de prometer energia

1. **Gerenciamento de portas → PoE**.
2. Modo **Class Limit**: o switch reserva o máximo da classe, não só o que o aparelho gasta agora.
3. Veja GE5: access point, classe 4, estado On. GE3 e GE4: telefones. A soma cabe em 195 W.
4. Prioridade **Critical** ganha de **High**, que ganha de **Low**, se um dia a soma passar do orçamento. Aí a coluna mostra Denied.

**Como explicar.** “PoE é a tomada dentro do cabo. Classe 4 pode pedir até 30 W. Eu não invento o watt: o aparelho anuncia a classe e o switch decide se ainda tem folga.”

## 9. Gravar de verdade

1. Clique no **disquete** laranja.
2. Confira origem Running e destino Startup.
3. **Aplicar**. O disquete para de piscar e a faixa laranja some.

Teste a ideia, sem precisar fazer se não quiser: em **Administração → Reiniciar**, a caixa de salvar vem marcada. Se alguém desmarcar e a execução estiver diferente da inicialização, o reboot volta o arquivo antigo.

**Como explicar.** “Aplicar é o presente. O disquete é a memória depois do reboot. Eu só digo que a rede está pronta quando o disquete parou de piscar.”

## 10. Provar que ficou salvo

1. **Status e estatísticas → Resumo do sistema**: nome `SW-ESCRITORIO` e IP 192.168.1.254.
2. **Configurações de VLAN**: 1, 10 e 20.
3. **Configurações de interface**: GE1 access 10; TE1 trunk com 10 e 20.
4. **Administração → Operações de arquivo**: dá para baixar a running-config. A restauração devolve o arquivo para a execução e o disquete volta a pedir o save.

## Roteiro curto para apresentar

1. Painel: verde, âmbar, PoE. Diga que âmbar é reserva.
2. Crie a VLAN 10 e mostre que a sala ainda está vazia.
3. Passe a GE1 para access 10. “Um cabo, uma rede, sem etiqueta.”
4. Passe a TE1 para trunk 10 e 20. “Um cabo, várias redes, com etiqueta.”
5. Aponte GE24 no STP. “O círculo foi cortado de propósito.”
6. Salve no disquete e explique running e startup em uma frase cada.

## Perguntas que costumam aparecer

**Por que o PC não navega depois que eu criei a VLAN 10?**  
Criar a VLAN não entrega IP. Quem entrega IP é o roteador, na interface dessa VLAN. O switch só passou o quadro para o tronco. O outro lado precisa ter a VLAN 10 e um DHCP.

**Posso apagar a VLAN 1?**  
Não. Ela é a padrão e, neste laboratório, também é a VLAN de gerência. Apagar a gerência é perder o caminho até 192.168.1.254.

**Access e trunk na mesma frase?**  
Access fala com o aparelho final. Trunk fala com outro switch ou com o roteador.

**O disquete e o Aplicar fazem a mesma coisa?**  
Não. Aplicar muda o que está valendo. O disquete copia isso para o arquivo de boot.

**A senha da página é a senha do Wi-Fi?**  
Nenhuma das duas é senha de Wi-Fi. `cisco` entra na administração do switch. Quem faz Wi-Fi aqui é o access point ligado na GE5, e a senha dele se configura no AP ou no roteador.

**Dá para juntar este switch ao roteador TP-Link do outro endereço?**  
São dois simuladores independentes. O tutorial assume um roteador de núcleo do lado da TE1; esse roteador não é o Archer da outra página. Use os dois para comparar papéis: o Archer entrega internet e Wi-Fi; o CBS350 separa VLANs e alimenta o telefone.
