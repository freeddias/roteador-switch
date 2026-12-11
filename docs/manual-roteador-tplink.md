# Manual e tutorial — Roteador TP-Link Archer BE550

Este texto ensina a usar o simulador e a explicar cada configuração. O aparelho representado é um Archer BE550, Wi-Fi 7 (BE9300).

Endereço: http://localhost:3000  
Senha inicial: `admin`

Se a página não abrir, na pasta do projeto execute `npm start`.

## O que este sistema é

É a página de administração de um roteador, no mesmo estilo da interface TP-Link. Tudo que você salva fica neste computador. A rede real do PC, o Wi-Fi da casa e a internet não são alterados. O teste de ping usa a conexão do computador; o restante é simulado.

Dá para dizer assim: “Estou configurando um roteador virtual. As opções são as de um Archer moderno, mas nenhum cabo ou rádio de verdade muda.”

## Como a tela funciona

Depois de entrar, a tela tem três regiões.

1. **Faixa de cima.** Mostra o modelo, o idioma (PT ou EN), o TP-Link ID, Reiniciar e Sair.
2. **Menu da esquerda.** A chave **Básico / Avançado** muda a lista. Básico é o dia a dia. Avançado é o conjunto completo.
3. **Área da direita.** É a página aberta. No fim de quase todo formulário existe **SALVAR**. Sem esse botão, a alteração não entra.

Uma faixa verde confirma “Operação bem-sucedida”. Se o roteador estiver em **modo ponto de acesso**, alguns itens ficam indisponíveis: DHCP, rotas, NAT, VPN, controle dos pais, QoS, IPv6 e IPTV. Nesses itens o roteador deixa de ser o “chefe” da rede e só repete o Wi-Fi.

## Conceitos para explicar antes de configurar

| Ideia | Em uma frase |
| --- | --- |
| Roteador | Liga a rede de casa à internet e entrega endereço aos aparelhos. |
| WAN | O lado da internet (o cabo que vem do modem ou da operadora). |
| LAN | O lado de dentro: computadores, TVs e o Wi-Fi. Aqui o endereço do roteador é 192.168.0.1. |
| DHCP | O serviço que empresta um endereço IP a cada aparelho que entra. |
| SSID | O nome da rede Wi-Fi que aparece no celular. |
| Faixa 2.4, 5 e 6 GHz | Três “pistas” de rádio. 2.4 vai mais longe e é mais lenta. 5 é mais rápida. 6 GHz é a pista nova do Wi-Fi 6E/7. |
| MLO | No Wi-Fi 7, o aparelho pode usar mais de uma faixa ao mesmo tempo. |
| NAT | Traduz o endereço de dentro para o endereço público da internet. Por isso um servidor de casa não aparece sozinho lá fora. |
| Encaminhamento de porta | Abre uma porta de fora até um aparelho de dentro. |
| Mesh | Vários pontos de Wi-Fi com o mesmo nome, para a casa inteira. |
| Convidados | Uma rede separada para visitas, sem acesso aos seus arquivos. |

## Mapa dos menus

**Básico:** Mapa da Rede, Internet, Wireless, Rede de Convidados, USB, HomeShield, TP-Link ID.

**Avançado**

| Grupo | Páginas |
| --- | --- |
| Início | Status, Configuração Rápida, Modo de Operação |
| Rede | Internet, LAN, IPTV/VLAN, Servidor DHCP, DNS Dinâmico, Roteamento |
| Wireless | Configurações Wireless, Multi-Rede, Agenda, WPS, Configurações Adicionais |
| Redes extras | Rede de Convidados, Rede IoT, EasyMesh |
| USB | Armazenamento USB, Time Machine |
| HomeShield | Verificação de Rede, Controle dos Pais, QoS, Mais Recursos |
| Segurança | Firewall, Controle de Acesso, Vinculação IP e MAC, ALG, Isolamento |
| Encaminhamento NAT | Encaminhamento de Porta, Disparo de Porta, DMZ, UPnP |
| Servidor VPN | OpenVPN, PPTP, L2TP/IPSec, WireGuard, VPN Merge |
| Sistema | Hora e Idioma, Firmware, Backup, Reiniciar, Administração, Log, Diagnóstico, LED, ECO, Sobre |

# Tutorial — montar a rede de uma casa

Cenário para acompanhar e depois explicar:

> Uma casa recebe internet por IP dinâmico. O Wi-Fi da família se chama `Casa-WiFi`. Visitas usam outra rede. A TV da sala fica com IP fixo. O notebook de uma criança tem horário. Uma câmera precisa ser vista de fora na porta 8080.

Anote o que mudar. No fim, você deve conseguir contar a história sem olhar a tela.

## 1. Entrar e reconhecer o mapa

1. Abra http://localhost:3000.
2. Digite `admin` e entre.
3. Fique em **Básico → Mapa da Rede**.

Você vê a internet, o roteador em 192.168.0.1, a malha e os clientes. Os números de tráfego sobem e descem sozinhos: é a simulação ao vivo.

**Como explicar.** “O mapa é o raio-x da casa. Se a internet aparece conectada, o roteador já tem um endereço público. Os clientes são os aparelhos que pediram IP.”

## 2. Confirmar a internet

1. Ainda no Básico, abra **Internet**.
2. O tipo vem como **IP dinâmico**. É o caso mais comum de fibra e cabo: a operadora entrega o endereço sozinha.
3. Não precisa mudar nada se a ideia é “a operadora manda o IP”. Clique em **SALVAR** só se alterar algum campo.

No Avançado, a mesma página **Rede → Internet** mostra mais: IP estático, PPPoE (usuário e senha da operadora), L2TP, PPTP, clone de MAC, VLAN da operadora e DNS seguro (DoT/DoH).

**Como explicar.** “IP dinâmico: o roteador pede o endereço e a operadora responde. PPPoE: além disso, entra com usuário e senha. IP estático: a operadora passou números fixos e eu digito um por um.”

## 3. Dar nome e senha ao Wi-Fi da família

1. **Básico → Wireless**, ou **Avançado → Wireless → Configurações Wireless**.
2. Deixe **Smart Connect** desligado nesta primeira vez, para ver as faixas separadas.
3. Abra a aba **2.4 GHz**.
4. Nome da rede: `Casa-WiFi-2.4`. Senha: uma frase com letra e número, por exemplo `Casa#2026wifi`.
5. Segurança: **WPA2/WPA3-Personal**. Canal: **Auto**.
6. Aba **5 GHz**: nome `Casa-WiFi-5`, a mesma qualidade de senha, segurança WPA2/WPA3.
7. Aba **6 GHz**: nome `Casa-WiFi-6`. Nesta faixa a segurança é WPA3 (ou OWE, que é rede aberta criptografada). A senha só aparece no modo WPA3.
8. Aba **MLO**: pode ficar desligada agora. Ela cria uma rede única para aparelhos Wi-Fi 7.
9. **SALVAR**.

**Como explicar.** “Separei as faixas para saber em qual o celular entrou. 2.4 é o corredor longo; 5 e 6 são as pistas rápidas. WPA2/WPA3 aceita celular antigo e celular novo. No 6 GHz não existe WPA2: ou é WPA3, ou a rede nem sobe.”

Se quiser um nome só, volte e marque **Unir 2.4 GHz e 5 GHz no mesmo SSID** (Smart Connect). O 6 GHz continua separado, porque muitos aparelhos não o enxergam.

## 4. Abrir a rede de visitas

1. **Básico → Rede de Convidados** (também existe no Avançado).
2. Ative a rede de 2.4 GHz, ou a de 5 GHz se os celulares forem recentes.
3. SSID: `Casa-Visitas`. Senha própria, diferente da família.
4. **SALVAR**.

**Como explicar.** “Visita não entra na rede da família. Ela navega, mas não alcança a TV, o computador nem o HD. A senha pode ser entregue sem abrir a rede principal.”

## 5. Reservar o IP da TV

Um IP emprestado pode mudar. Impressora, TV e câmera ficam mais fáceis de achar com reserva. O laboratório já traz a Smart TV em 192.168.0.103. Você pode editar essa reserva ou criar outra.

1. **Avançado → Rede → Servidor DHCP**.
2. Confira o intervalo. O padrão empresta de 192.168.0.100 até 192.168.0.249. O roteador continua sendo 192.168.0.1.
3. No cartão **Reserva de endereço**, clique em **ADICIONAR**.
4. Preencha o MAC da TV, o IP `192.168.0.50` e a descrição `TV da sala`. Confirme. A linha entra na tabela.
5. Se a TV já tinha outra reserva, exclua a antiga para não haver dois IPs para o mesmo MAC.

**Como explicar.** “O DHCP continua automático para o celular. A TV tem cadeira marcada: sempre que ela pedir endereço, recebe o .50. Eu não desliguei o DHCP; só fixei um cliente.”

## 6. Limitar o horário de um aparelho

1. **Avançado → HomeShield → Controle dos Pais**.
2. Clique em **ADICIONAR**.
3. Nome: `Criança`. Faixa: **Criança**.
4. Marque **Horário de dormir**. De `21:00` até `07:00`.
5. Marque **Limite diário**. Por exemplo 2 horas em dia de semana e 3 no fim de semana.
6. Em **Dispositivos**, marque o aparelho da criança (no laboratório, o Notebook-Fred ou o que você escolher).
7. Confirme. O perfil aparece na tabela **Perfis da família**.

**Como explicar.** “O roteador reconhece o aparelho do perfil. Fora do horário de dormir, e depois do limite de horas, a internet daquele cliente para. A senha do Wi-Fi não muda.”

## 7. Deixar a câmera visível de fora

A página já tem uma regra de exemplo, “Servidor Web”, na porta externa 80. A porta externa não pode se repetir. Neste passo a câmera usa outra porta.

1. **Avançado → Encaminhamento NAT → Encaminhamento de Porta**.
2. Clique em **ADICIONAR**.
3. Serviço comum: **Personalizado**. Nome: `Camera`. Porta externa: `8080`. Porta interna: `80`. Protocolo: **TCP**. IP do dispositivo: `192.168.0.60`. Deixe **Ativar** marcado.
4. Confirme. A linha entra em **Servidores virtuais**.

**Como explicar.** “Na internet só existe o endereço do roteador. Esta regra diz: se chegar algo na porta 8080, entregue para a câmera na porta 80. Sem a regra, o NAT joga o pedido fora.”

Não use DMZ para isso. DMZ joga todas as portas para um único aparelho e deixa esse aparelho exposto.

## 8. Conferir e guardar uma cópia

1. Volte ao **Mapa da Rede** e confira internet, clientes e o nome do Wi-Fi.
2. **Avançado → Sistema → Backup e Restauração**. Baixe o backup.
3. Se quiser recomeçar do zero, a restauração de fábrica está na mesma área. A senha volta a ser `admin`.

**Como explicar.** “O backup é a foto da configuração. Se alguém errar um campo, eu devolvo o arquivo em vez de refazer tudo.”

## Roteiro curto para apresentar

1. Mostre o mapa e diga quem é WAN, quem é LAN e quem são os clientes.
2. Mostre as três faixas de Wi-Fi e por que o 6 GHz exige WPA3.
3. Mostre a rede de visitas como uma segunda porta, não como “a mesma senha mais fraca”.
4. Mostre a reserva DHCP como “cadeira marcada”.
5. Mostre o encaminhamento como “uma campainha com o número da porta”.
6. Feche no backup: configuração sem cópia se perde no reset.

## Perguntas que costumam aparecer

**A senha do Wi-Fi e a senha de entrar na página são a mesma?**  
Não. `admin` abre a administração. A senha do SSID é a que o celular pede.

**Salvei e o celular real não entrou na rede.**  
Este programa não cria Wi-Fi de verdade. Ele guarda a configuração como o site do roteador faria.

**O que é a rede IoT?**  
É outra rede, pensada para lâmpada, tomada e câmera. Fica separada dos computadores. Está em **Avançado → Rede IoT**.

**Para que serve o EasyMesh?**  
Para acrescentar um repetidor compatível e manter um único nome de rede pela casa. O mapa já mostra um controlador e um extensor de exemplo.

**Posso mudar o idioma?**  
Sim. O botão PT/EN fica na faixa de cima.
