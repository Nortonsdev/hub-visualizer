// Hub Visualizer - feito por Nort0n - https://github.com/Nortonsdev/hub-visualizer
// Lista de clientes que o usuario adicionou, nomes dados aos objetos e as respostas para a interface.
using System; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Linq; using System.Security.Cryptography;
using System.Text; using System.Threading; using System.Web.Script.Serialization;

namespace HubVisualizer {
  // um cliente da lista (gravado em bibliotecas.json)
  class Registro {
    public string id { get; set; } public string nome { get; set; } public string dat { get; set; } public string spr { get; set; }
    public string marca { get; set; }                 // tamanho + data do .dat na ultima abertura
    public int[] contagens { get; set; }              // ultimo id de cada categoria nessa abertura
    public int[] antes { get; set; }                  // idem, antes da ultima atualizacao do .dat (para mostrar o que e novo)
  }
  class Lista { public string atual { get; set; } public List<Registro> clientes { get; set; } }

  class Biblioteca {
    readonly string raiz, arqLista; readonly object trava = new object();
    Lista lista; Cliente aberto; string abertoId, etapa = "", erro; int pct; bool carregando; int versao;
    Dictionary<int, string>[] nomes = NomesVazios();

    public Biblioteca(string raiz) {
      this.raiz = raiz; arqLista = Path.Combine(raiz, "bibliotecas.json");
      try { lista = Js().Deserialize<Lista>(File.ReadAllText(arqLista, Encoding.UTF8)); } catch (Exception) { }
      if (lista == null) lista = new Lista(); if (lista.clientes == null) lista.clientes = new List<Registro>();
    }
    static JavaScriptSerializer Js() { return new JavaScriptSerializer { MaxJsonLength = int.MaxValue }; }
    static Dictionary<int, string>[] NomesVazios() { return Cliente.Cats.Select(c => new Dictionary<int, string>()).ToArray(); }
    static void Gravar(string p, string t) { Directory.CreateDirectory(Path.GetDirectoryName(p)); File.WriteAllText(p + ".tmp", t, new UTF8Encoding(false)); if (File.Exists(p)) File.Delete(p); File.Move(p + ".tmp", p); }
    void Salvar() { Gravar(arqLista, Js().Serialize(lista)); }
    public Cliente Aberto { get { lock (trava) return aberto; } }
    Registro Achar(string id) { return lista.clientes.FirstOrDefault(r => r.id == id); }
    public string NomeCliente(string id) { lock (trava) { var r = Achar(id ?? lista.atual); return r == null ? "cliente" : r.nome; } }

    // ------------------------------------------------------------ clientes
    // aceita o .dat ou o .spr e acha o outro na mesma pasta
    public void Adicionar(string arquivo) {
      string pasta = Path.GetDirectoryName(Path.GetFullPath(arquivo)), baseNome = Path.GetFileNameWithoutExtension(arquivo);
      string dat = Path.Combine(pasta, baseNome + ".dat"), spr = Path.Combine(pasta, baseNome + ".spr");
      if (!File.Exists(dat)) throw new Exception("Não achei o arquivo " + baseNome + ".dat nessa pasta.");
      if (!File.Exists(spr)) throw new Exception("Não achei o arquivo " + baseNome + ".spr nessa pasta. O .dat e o .spr precisam estar juntos.");
      string id; using (var m = MD5.Create()) id = string.Concat(m.ComputeHash(Encoding.UTF8.GetBytes(dat.ToLowerInvariant())).Take(8).Select(b => b.ToString("x2")));
      lock (trava) {
        if (Achar(id) == null) lista.clientes.Add(new Registro { id = id, dat = dat, spr = spr, nome = NomeDaPasta(pasta) });
        Salvar();
      }
      string txt = Path.Combine(pasta, "nomes.txt"); if (File.Exists(txt) && !File.Exists(ArqNomes(id))) Gravar(ArqNomes(id), File.ReadAllText(txt, Encoding.UTF8));
      Usar(id);
    }
    // pula nomes genericos de pasta (data\things\1098) para sugerir um nome util
    static string NomeDaPasta(string p) {
      var fora = new HashSet<string> { "data", "things", "client", "cliente", "bin" }; string s = p;
      while (!string.IsNullOrEmpty(s)) { string n = Path.GetFileName(s); int x; if (n.Length > 0 && !fora.Contains(n.ToLowerInvariant()) && !int.TryParse(n, out x)) return char.ToUpper(n[0]) + n.Substring(1); s = Path.GetDirectoryName(s); }
      return "Meu servidor";
    }
    public void Usar(string id) {
      Registro r; int minha;
      lock (trava) {
        r = Achar(id); if (r == null) throw new Exception("Cliente não encontrado na lista.");
        lista.atual = id; Salvar(); carregando = true; erro = null; pct = 0; etapa = "Abrindo"; minha = ++versao;
      }
      var t = new Thread(() => {
        Cliente c = null; string e = null; Dictionary<int, string>[] nn = null;
        try {
          if (!File.Exists(r.dat) || !File.Exists(r.spr)) throw new Exception("Os arquivos não estão mais em " + Path.GetDirectoryName(r.dat) + ".");
          c = Cliente.Abrir(r.dat, r.spr, Path.Combine(raiz, "cache", id + ".caixas"), (et, p) => { lock (trava) if (versao == minha) { etapa = et; pct = p; } });
          nn = LerNomes(ArqNomes(id));
        } catch (Exception ex) { e = ex.Message; }
        lock (trava) {
          if (versao != minha) { if (c != null) c.Dispose(); return; }
          if (aberto != null) aberto.Dispose();
          aberto = c; abertoId = c == null ? null : id; erro = e; nomes = nn ?? NomesVazios(); carregando = false; pct = 100;
          if (c != null) {
            var fi = new FileInfo(r.dat); string m = fi.Length + ":" + fi.LastWriteTimeUtc.Ticks;
            if (r.marca != null && r.marca != m && r.contagens != null) r.antes = r.contagens;
            r.marca = m; r.contagens = (int[])c.Maximos.Clone(); Salvar();
          }
        }
      }) { IsBackground = true };
      t.Start();
    }
    public void AbrirUltimo() { string id; lock (trava) id = lista.atual; if (id != null && Achar(id) != null) Usar(id); }
    public void Renomear(string id, string nome) { nome = (nome ?? "").Trim(); if (nome.Length == 0) return; lock (trava) { var r = Achar(id); if (r != null) { r.nome = nome.Length > 60 ? nome.Substring(0, 60) : nome; Salvar(); } } }
    // tira so da lista: os arquivos do servidor nunca sao tocados
    public void Remover(string id) {
      lock (trava) {
        lista.clientes.RemoveAll(r => r.id == id);
        if (lista.atual == id) { lista.atual = null; versao++; carregando = false; if (aberto != null) aberto.Dispose(); aberto = null; abertoId = null; }
        Salvar();
      }
      try { File.Delete(Path.Combine(raiz, "cache", id + ".caixas")); } catch (IOException) { }
    }

    // ------------------------------------------------------------ nomes (texto simples: "[outfits]" e linhas "7 = charizard")
    string ArqNomes(string id) { return Path.Combine(raiz, "nomes", id + ".txt"); }
    static Dictionary<int, string>[] LerNomes(string p) {
      var n = NomesVazios(); if (!File.Exists(p)) return n; int c = -1;
      foreach (var bruta in File.ReadAllLines(p, Encoding.UTF8)) {
        string l = bruta.Trim(); if (l.Length == 0 || l[0] == '#') continue;
        if (l[0] == '[') { c = Array.IndexOf(Cliente.Cats, l.Trim('[', ']').Trim().ToLowerInvariant()); continue; }
        int i = l.IndexOf('='), id; if (c < 0 || i < 1 || !int.TryParse(l.Substring(0, i).Trim(), out id)) continue;
        string v = l.Substring(i + 1).Trim(); if (v.Length > 0) n[c][id] = v;
      }
      return n;
    }
    static string TextoNomes(Dictionary<int, string>[] n) {
      var s = new StringBuilder("# Nomes do Hub Visualizer (feito por Nort0n)\r\n# Formato: id = nome\r\n");
      for (int c = 0; c < 4; c++) { s.Append("\r\n[" + Cliente.Cats[c] + "]\r\n"); foreach (var k in n[c].OrderBy(x => x.Key)) s.Append(k.Key + " = " + k.Value + "\r\n"); }
      return s.ToString();
    }
    public string NomeDe(string cat, int id) { lock (trava) { int c = Array.IndexOf(Cliente.Cats, cat); string v; return c >= 0 && nomes[c].TryGetValue(id, out v) ? v : ""; } }
    public void Nomear(string cat, int id, string nome) {
      lock (trava) {
        int c = Array.IndexOf(Cliente.Cats, cat); if (c < 0 || abertoId == null) return;
        nome = (nome ?? "").Replace("\r", " ").Replace("\n", " ").Trim(); if (nome.Length == 0) nomes[c].Remove(id); else nomes[c][id] = nome;
        Gravar(ArqNomes(abertoId), TextoNomes(nomes));
      }
    }
    public int ImportarNomes(string arquivo) {
      var n = LerNomes(arquivo); int t = n.Sum(x => x.Count); if (t == 0) throw new Exception("Não achei nenhum nome nesse arquivo. Use linhas como \"7 = charizard\" embaixo de [outfits].");
      lock (trava) { if (abertoId == null) throw new Exception("Abra um cliente antes de importar nomes."); for (int c = 0; c < 4; c++) foreach (var k in n[c]) nomes[c][k.Key] = k.Value; Gravar(ArqNomes(abertoId), TextoNomes(nomes)); }
      return t;
    }
    public void ExportarNomes(string arquivo) { lock (trava) File.WriteAllText(arquivo, TextoNomes(nomes), new UTF8Encoding(false)); }

    // ------------------------------------------------------------ respostas para a interface
    // devolve null quando o caminho nao existe
    public byte[] Responder(string caminho, out string tipo) {
      tipo = "application/json; charset=utf-8"; var p = caminho.Trim('/').Split('/');
      if (p[0] == "estado.json") return Utf(Estado());
      Cliente c; string id; lock (trava) { c = aberto; id = abertoId; } if (c == null || p[0] != id || p.Length < 2) return null;
      if (p[1] == "meta.json") return Utf(Meta(c));
      if (p[1] == "nomes.json") lock (trava) return Utf(Js().Serialize(Cliente.Cats.Select((k, i) => new { k, i }).ToDictionary(x => x.k, x => nomes[x.i].ToDictionary(y => y.Key.ToString(), y => y.Value))));
      if (p[1] == "info" && p.Length == 3) { int k = Array.IndexOf(Cliente.Cats, p[2].Replace(".json", "")); return k < 0 ? null : Utf(Info(c, k)); }
      if (p[1] == "sheets" && p.Length == 4) {
        int k = Array.IndexOf(Cliente.Cats, p[2]), n; Objeto o;
        if (k < 0 || !int.TryParse(p[3].Replace(".png", ""), out n) || !c.Objetos[k].TryGetValue(n, out o) || o.Vazio) return null;
        int w, h; var px = c.Sheet(o, out w, out h); tipo = "image/png"; return Png.Codificar(px, w, h);
      }
      return null;
    }
    static byte[] Utf(string s) { return Encoding.UTF8.GetBytes(s); }
    string Estado() {
      lock (trava) return Js().Serialize(new Dictionary<string, object> {
        { "carregando", carregando }, { "etapa", etapa }, { "pct", pct }, { "erro", erro }, { "aberto", abertoId }, { "atual", lista.atual }, { "versao", versao }, { "programa", Programa.Versao },
        { "clientes", lista.clientes.Select(r => new { r.id, r.nome, pasta = Path.GetDirectoryName(r.dat), arquivo = Path.GetFileName(r.dat), existe = File.Exists(r.dat) && File.Exists(r.spr) }).ToArray() } });
    }
    // objeto: [larg, alt, camadas, padrao x, y, z, quadros, ms, x0, y0, x1, y1 (area com pixels)]
    string Meta(Cliente c) {
      Registro r; lock (trava) r = Achar(abertoId); var s = new StringBuilder(1 << 20); s.Append('{');
      for (int k = 0; k < 4; k++) {
        s.Append('"').Append(Cliente.Cats[k]).Append("\":{"); bool v = false;
        foreach (var o in c.Objetos[k]) if (!o.Value.Vazio) {
          var b = o.Value; if (v) s.Append(','); v = true;
          s.Append('"').Append(o.Key).Append("\":[").Append(string.Join(",", new[] { b.W * c.Tile, b.H * c.Tile, b.Camadas, b.PX, b.PY, b.PZ, b.Quadros, b.Ms, b.X0, b.Y0, b.X1, b.Y1 })).Append(']');
        }
        s.Append("},");
      }
      s.Append("\"tile\":" + c.Tile + ",\"vazios\":{" + string.Join(",", Cliente.Cats.Select((n, k) => "\"" + n + "\":[" + string.Join(",", c.Objetos[k].Where(o => o.Value.Vazio).Select(o => o.Key)) + "]")) + "},\"resumo\":");
      s.Append(Js().Serialize(new Dictionary<string, object> {
        { "nome", r == null ? "" : r.nome }, { "sprites", c.Sprites }, { "formato", c.Formato.ToString() }, { "alfa", c.Alfa }, { "dat", c.AssinaturaDat.ToString("X8") }, { "spr", c.AssinaturaSpr.ToString("X8") },
        { "data", File.GetLastWriteTime(c.ArqDat).ToString("dd/MM/yyyy", CultureInfo.InvariantCulture) },
        { "antes", r == null || r.antes == null ? null : Cliente.Cats.Select((n, k) => new { n, k }).ToDictionary(x => x.n, x => (object)r.antes[x.k]) } }));
      return s.Append('}').ToString();
    }
    static string Info(Cliente c, int k) {
      var s = new StringBuilder(1 << 20); s.Append('{'); bool v = false; var js = Js();
      foreach (var o in c.Objetos[k]) {
        if (v) s.Append(','); v = true;
        s.Append('"').Append(o.Key).Append("\":{\"a\":").Append(js.Serialize(o.Value.Flags.ToDictionary(x => x.Key.ToString(), x => x.Value))).Append(",\"ex\":").Append(o.Value.Exato).Append(",\"s\":[").Append(string.Join(",", o.Value.Sprites)).Append("]}");
      }
      return s.Append('}').ToString();
    }
  }
}
