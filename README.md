<div align="center">
  <h1>🚔 Projeto-ATS</h1>
  <h3>Sistema de Administração, Transparência e Segurança</h3>

  <p>
    🛠️ <strong>Node.js + Express + Front-End SPA</strong><br>
    📊 Gerenciamento de funcionários, materiais e relatórios operacionais<br>
    🔐 Módulo confidencial com autenticação por CPF e selos de sigilo
  </p>
</div>

<hr>

<h2>🧭 Sumário</h2>
<ol>
  <li><a href="#visao-geral">Visão Geral</a></li>
  <li><a href="#recursos-principais">Recursos Principais</a></li>
  <li><a href="#estrutura-do-projeto">Estrutura do Projeto</a></li>
  <li><a href="#instalacao-e-execucao">Instalação e Execução</a></li>
  <li><a href="#autenticacao-e-acesso-confidencial">Autenticação e Acesso Confidencial</a></li>
  <li><a href="#comandos-git">Comandos Git</a></li>
  <li><a href="#diagrama-de-fluxo">Diagrama de Fluxo do Módulo Confidencial</a></li>
  <li><a href="#licenca-e-creditos">Licença e Créditos</a></li>
</ol>

<hr>

<h2 id="visao-geral">🚀 Visão Geral</h2>

<p>
  O <strong>Projeto-ATS</strong> é uma aplicação completa para controle de efetivo e informações operacionais.
  Desenvolvida em Node.js + Express e interface SPA moderna, ela une desempenho, praticidade e segurança.
</p>

<p>O sistema gerencia:</p>
<ul>
  <li>👮‍♂️ Cadastro e consulta de funcionários</li>
  <li>🚗 Controle de veículos, armas e materiais</li>
  <li>📁 Documentos, IR e arquivos digitais</li>
  <li>🧩 <strong>Informações confidenciais</strong> com restrição de acesso e armazenamento local</li>
  <li>🖨️ Impressões e relatórios padronizados</li>
</ul>

<hr>

<h2 id="recursos-principais">🧰 Recursos Principais</h2>

<table>
  <thead>
    <tr>
      <th>Recurso</th>
      <th>Descrição</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>🔐 <strong>Informações Confidenciais</strong></td>
      <td>Anotações sigilosas por RE, protegidas por CPF autorizado</td>
    </tr>
    <tr>
      <td>💾 <strong>Armazenamento Local</strong></td>
      <td><code>localStorage</code> + JSON no backend para persistência leve</td>
    </tr>
    <tr>
      <td>⚙️ <strong>API Express (server.js)</strong></td>
      <td>CRUD completo via <code>db/employees.json</code> e upload com Multer</td>
    </tr>
    <tr>
      <td>🧭 <strong>Interface SPA</strong></td>
      <td>HTML/CSS + JS modular (<code>scripts.js</code>, <code>info_modal_patch.js</code>)</td>
    </tr>
    <tr>
      <td>🧩 <strong>Design Responsivo</strong></td>
      <td>Layout flexível, grid moderno e uso de FontAwesome</td>
    </tr>
    <tr>
      <td>🖥️ <strong>Painel Unificado</strong></td>
      <td>Exibição de perfil, cards e documentos integrados</td>
    </tr>
  </tbody>
</table>

<hr>

<h2 id="estrutura-do-projeto">🏗 Estrutura do Projeto</h2>

<pre><code>Projeto-ATS/
│
├── assets/
│   ├── js/
│   └── css/
│
├── db/
│   └── employees.json
│
├── public/
│   └── uploads/
│
├── index.html
├── scripts.js
├── style.css
├── info_modal_patch.js
├── server.js
├── package.json
└── README.md
</code></pre>

<hr>

<h2 id="instalacao-e-execucao">⚙️ Instalação e Execução</h2>

<pre><code># 1️⃣ Clonar o repositório
git clone https://github.com/seu-usuario/Projeto-ATS.git
cd Projeto-ATS

# 2️⃣ Instalar dependências
npm install

# 3️⃣ Executar o servidor
npm start

# 4️⃣ Acessar no navegador
http://localhost:3000
</code></pre>

<hr>

<h2 id="autenticacao-e-acesso-confidencial">🛡️ Projeto-ATS — Sistema de Informações Confidenciais</h2>

<p>
  O <strong>Projeto-ATS</strong> é uma aplicação Node/Express + Front-End (SPA) para gerenciamento de funcionários,
  materiais e registros operacionais. Este módulo é responsável por armazenar observações sigilosas vinculadas a cada RE.
</p>

<h3>🔐 Informações confidenciais (HUB + Editor)</h3>

<p>
  O sistema permite manter <strong>anotações sigilosas</strong> por RE, com acesso restrito via CPF e
  indicação visual (escudo 🛡️) nos cards laterais e no card de perfil.
</p>

<h3>👤 Acesso restrito (CPF autorizado)</h3>

<ol>
  <li>Pressione <strong>Ctrl + Alt + I</strong> em qualquer tela.</li>
  <li>O modal <strong>“Acesso restrito”</strong> solicita o CPF.</li>
  <li>O CPF é validado contra <code>window.AUTHORIZED_CPFS</code> em <code>info_modal_patch.js</code>.</li>
  <li>Se for autorizado, o HUB é aberto automaticamente.</li>
</ol>

<pre><code>// Exemplo de lista autorizada em info_modal_patch.js
window.AUTHORIZED_CPFS = [
  "000.000.000-00",
  // ...
];
</code></pre>

<hr>

<h2>🧭 Resumo rápido</h2>

<table>
  <thead>
    <tr>
      <th>Atalho / Ação</th>
      <th>Resultado</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Ctrl + Alt + I</strong></td>
      <td>Abre autenticação (modal CPF)</td>
    </tr>
    <tr>
      <td><strong>CPF autorizado</strong></td>
      <td>Acesso ao HUB</td>
    </tr>
    <tr>
      <td><strong>Adicionar RE</strong></td>
      <td>Abre editor de anotações</td>
    </tr>
    <tr>
      <td><strong>Salvar</strong></td>
      <td>Escudo aparece</td>
    </tr>
    <tr>
      <td><strong>Excluir</strong></td>
      <td>Escudo some</td>
    </tr>
    <tr>
      <td><strong>Excluir RE no HUB</strong></td>
      <td>Limpa segredo e atualiza UI (cards + perfil)</td>
    </tr>
    <tr>
      <td><strong>clearAllSecrets()</strong></td>
      <td>Apaga tudo do <code>localStorage</code></td>
    </tr>
  </tbody>
</table>

<hr>

<h2 id="comandos-git">⚙️ Comandos Git</h2>

<pre><code># Verificar alterações
git status

# Adicionar arquivos modificados
git add .

# Criar commit
git commit -m "feat: atualização do módulo confidencial e doc principal"

# Enviar ao repositório remoto
git push origin main
</code></pre>

<hr>

<h2 id="diagrama-de-fluxo">🧠 Diagrama de Fluxo do Módulo Confidencial</h2>

<p>
  Abaixo o fluxo lógico do módulo de informações confidenciais (texto em formato Mermaid para referência):
</p>

<pre><code>flowchart TD
    A -->[Ctrl + Alt + I] --> B[Modal de CPF - Autenticação]
    B -->|CPF autorizado| C[Abre HUB de Informações Confidenciais]
    C --> D[Adicionar RE (sem dígito)]
    D --> E[Abrir Editor (modal de anotações)]
    E --> F[Salvar ou Excluir informações]
    F --> G[Atualiza escudos nos cards]
    G --> H[Render lateral + Perfil sincronizados]
    E -->|Excluir RE no HUB| I[Limpa segredo e remove escudo]
</code></pre>

<p>
  Se quiser renderizar o diagrama em Mermaid em outro lugar, basta copiar o bloco acima e colar em um editor Mermaid compatível.
</p>

<hr>

<h2 id="licenca-e-creditos">📜 Licença e Créditos</h2>

<p>
  Este projeto é de uso interno e educativo, com código desenvolvido por <strong>Clayton de Farias Soares | claytonnsoares@gmail.com </strong>.<br>
  Baseado em arquitetura <strong>Node.js / Express / Front-End SPA</strong>.
</p>

<p>© 2025 Projeto-ATS. Todos os direitos reservados.<br>
Desenvolvido com dedicação e atenção aos detalhes.</p>

<div align="center">
  <p>🧩 <em>Projeto-ATS — Sistema Integrado de Gestão Operacional e Confidencial</em></p>
</div>
