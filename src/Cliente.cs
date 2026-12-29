// Hub Visualizer - feito por Nort0n - https://github.com/Nortonsdev/hub-visualizer
// Le Tibia.dat + Tibia.spr direto do disco, sem converter nem extrair nada. O formato e descoberto sozinho:
//   dat: flags 7.80-8.54, 8.60-9.86 ou 10.10-10.98; ids de sprite u16/u32; duracao de quadros; frame groups
//   spr: quantidade u16/u32; pixels RGB ou RGBA; sprites de 32, 64 ou 128 px
using System; using System.Collections.Concurrent; using System.Collections.Generic; using System.IO; using System.IO.Compression;
using System.Linq; using System.Text;

namespace HubVisualizer {
  class Objeto {
    public int W, H, Exato, Camadas, PX, PY, PZ, Quadros, Ms;
    public uint[] Sprites;
    public Dictionary<int, object> Flags;
    public int X0, Y0, X1, Y1;                 // area com pixels dentro da celula (px)
    public bool Vazio;
    public int Linhas { get { return PZ * PY * PX * Camadas; } }
  }

  class FormatoDat {
    public int Flags; public bool Ids32, Duracao, Grupos;
    public override string ToString() {
      return "flags " + (Flags == 1010 ? "10.10-10.98" : Flags == 860 ? "8.60-9.86" : "7.80-8.54") + (Ids32 ? ", extended" : "") + (Duracao ? ", frame durations" : "") + (Grupos ? ", frame groups" : "");
    }
  }

  class Cliente : IDisposable {
    public static readonly string[] Cats = { "items", "outfits", "effects", "missiles" };
    static readonly int[] MsPadrao = { 500, 150, 75, 150 };
    public string ArqDat, ArqSpr;
    public FormatoDat Formato;
    public uint AssinaturaDat, AssinaturaSpr;
    public Dictionary<int, Objeto>[] Objetos = new Dictionary<int, Objeto>[4];
    public int[] Maximos = new int[4];
    public int Sprites { get { return offs.Length; } }
    public int Tile = 32;
    public bool Alfa;
    uint[] offs; long tamSpr; byte[] caixas;   // 4 bytes por sprite: x0 y0 x1 y1 (x1 = 0 -> vazia)
    readonly ConcurrentBag<FileStream> leitores = new ConcurrentBag<FileStream>();

    // ---------------------------------------------------------------- abrir
    public static Cliente Abrir(string dat, string spr, string cacheCaixas, Action<string, int> progresso) {
      var c = new Cliente { ArqDat = dat, ArqSpr = spr };
      progresso("Lendo o " + Path.GetFileName(spr), 2);
      c.LerCabecalhoSpr();
      progresso("Reconhecendo o formato do " + Path.GetFileName(dat), 6);
      c.LerDat(File.ReadAllBytes(dat));
      progresso("Medindo as sprites", 12);
      c.CarregarCaixas(cacheCaixas, p => progresso("Medindo as sprites", 12 + p * 80 / 100));
      progresso("Montando os objetos", 94);
      c.MedirObjetos();
      return c;
    }

    // ---------------------------------------------------------------- dat
    static readonly HashSet<int> U16 = new HashSet<int> { 0x00, 0x08, 0x09, 0x1A, 0x1D, 0x1E, 0x21, 0x23 };
    static readonly HashSet<int> DoisU16 = new HashSet<int> { 0x16, 0x19 };
    public const int FlagCarregavel = 0xFD;    // so existe nos clientes 7.80-8.54

    // numero da flag no arquivo -> numero usado pelo 10.98 (e pelo Object Builder); -1 = nao existe nesta versao
    static int Normalizar(int a, int versao) {
      if (a == 0xFE) return versao == 1010 ? a : -1;
      if (versao == 860) { if (a > 0x25) return -1; return a < 16 ? a : a + 1; }
      if (versao == 780) { if (a > 0x22) return -1; if (a < 8) return a; if (a == 8) return FlagCarregavel; return a <= 16 ? a - 1 : a; }
      return a <= 0x26 ? a : -1;
    }

    void LerDat(byte[] d) {
      if (d.Length < 12) throw new Exception("O arquivo .dat está vazio ou incompleto.");
      var dica = Otfi.Ler(ArqDat);
      var tent = new List<FormatoDat>();
      foreach (int fl in new[] { 1010, 860, 780 }) foreach (bool e in new[] { true, false }) foreach (bool du in new[] { false, true }) foreach (bool g in new[] { false, true })
        tent.Add(new FormatoDat { Flags = fl, Ids32 = e, Duracao = du, Grupos = g });
      if (dica != null) tent = tent.OrderBy(t => (t.Ids32 == dica.Extended ? 0 : 1) + (t.Duracao == dica.Duracao ? 0 : 1) + (t.Grupos == dica.Grupos ? 0 : 1)).ToList();
      // mais de um formato pode "fechar" por coincidencia: vale o que tem menos flags fora de ordem (o cliente sempre grava em ordem crescente)
      FormatoDat m = null; int menos = int.MaxValue;
      foreach (var t in tent) if (Percorrer(d, t, false) && foraDeOrdem < menos) { m = t; menos = foraDeOrdem; if (menos == 0) break; }
      if (m != null) {
        // 7.80-8.54 e 10.10-10.98 as vezes leem igual: no 10.x a flag 0x0C e "bloqueia passagem" (muito comum), no 8.54 e "liquido" (rara)
        Percorrer(d, m, false); bool antigo = usoFlags[0x0C] * 10 < usoFlags[0x0D];
        if (m.Flags != 860 && antigo != (m.Flags == 780)) {
          var alt = new FormatoDat { Flags = antigo ? 780 : 1010, Ids32 = m.Ids32, Duracao = m.Duracao, Grupos = m.Grupos };
          if (Percorrer(d, alt, false) && foraDeOrdem <= menos) m = alt;
        }
        Formato = m; Percorrer(d, m, true); return;
      }
      throw new Exception("Não reconheci o formato deste .dat. Ele pode estar criptografado, incompleto ou ser de uma versão fora de 7.80 a 10.98.");
    }

    readonly int[] usoFlags = new int[256]; int foraDeOrdem;
    // guardar = false: so confere se o arquivo inteiro faz sentido neste formato (terminar exatamente no fim)
    bool Percorrer(byte[] d, FormatoDat f, bool guardar) {
      AssinaturaDat = BitConverter.ToUInt32(d, 0);
      int p = 12, fim = d.Length; Array.Clear(usoFlags, 0, 256); foraDeOrdem = 0;
      for (int c = 0; c < 4; c++) {
        int max = BitConverter.ToUInt16(d, 4 + c * 2);
        if (guardar) { Objetos[c] = new Dictionary<int, Objeto>(max); Maximos[c] = max; }
        for (int id = c == 0 ? 100 : 1; id <= max; id++) {
          Dictionary<int, object> fl = guardar ? new Dictionary<int, object>() : null;
          for (int ant = -1; ;) {
            if (p >= fim) return false;
            int bruto = d[p++]; if (bruto == 0xFF) break; usoFlags[bruto]++; if (bruto < ant) foraDeOrdem++; ant = bruto;
            int a = Normalizar(bruto, f.Flags); if (a < 0) return false;
            object v = 1;
            if (U16.Contains(a)) { if (p + 2 > fim) return false; v = (int)BitConverter.ToUInt16(d, p); p += 2; }
            else if (DoisU16.Contains(a)) { if (p + 4 > fim) return false; v = new[] { (int)BitConverter.ToUInt16(d, p), (int)BitConverter.ToUInt16(d, p + 2) }; p += 4; }
            else if (a == 0x22) {
              if (p + 8 > fim) return false;
              int n = BitConverter.ToUInt16(d, p + 6); if (p + 12 + n > fim) return false;
              v = new object[] { (int)BitConverter.ToUInt16(d, p), (int)BitConverter.ToUInt16(d, p + 2), (int)BitConverter.ToUInt16(d, p + 4), Encoding.GetEncoding(28591).GetString(d, p + 8, n),
                (int)BitConverter.ToUInt16(d, p + 8 + n), (int)BitConverter.ToUInt16(d, p + 10 + n) };
              p += 12 + n;
            }
            if (guardar) fl[a] = v;
          }
          int grupos = 1;
          if (c == 1 && f.Grupos) { if (p >= fim) return false; grupos = d[p++]; if (grupos < 1 || grupos > 8) return false; }
          Objeto melhor = null;
          for (int g = 0; g < grupos; g++) {
            if (c == 1 && f.Grupos) p++;                                   // tipo do grupo (parado / andando)
            if (p + 8 > fim) return false;
            int w = d[p++], h = d[p++], ex = 0; if (w > 1 || h > 1) ex = d[p++];
            if (w < 1 || h < 1 || w > 64 || h > 64 || p + 5 > fim) return false;
            int L = d[p], px = d[p + 1], py = d[p + 2], pz = d[p + 3], q = d[p + 4]; p += 5;
            long n = (long)w * h * L * px * py * pz * q;
            if (n < 1 || n > 1000000) return false;
            int ms = 0;
            if (q > 1 && f.Duracao) {
              if (p + 6 + 8 * q > fim) return false;
              double soma = 0; for (int k = 0; k < q; k++) { uint mi = BitConverter.ToUInt32(d, p + 6 + 8 * k); if (mi > 3600000) return false; soma += mi; }
              ms = Math.Max(20, (int)Math.Round(soma / q)); p += 6 + 8 * q;
            }
            long bytes = n * (f.Ids32 ? 4 : 2); if (p + bytes > fim) return false;
            if (guardar) {
              if (melhor == null || q > melhor.Quadros) {                  // com varios grupos fica o de andar (mais quadros)
                var s = new uint[n];
                if (f.Ids32) Buffer.BlockCopy(d, p, s, 0, (int)bytes); else for (int k = 0; k < n; k++) s[k] = BitConverter.ToUInt16(d, p + 2 * k);
                melhor = new Objeto { W = w, H = h, Exato = ex, Camadas = L, PX = px, PY = py, PZ = pz, Quadros = q, Ms = ms > 0 ? ms : MsPadrao[c], Sprites = s, Flags = fl };
              }
            } else if (f.Ids32) { for (int k = 0; k < Math.Min(n, 4); k++) if (BitConverter.ToUInt32(d, p + 4 * k) > offs.Length) return false; }
            p += (int)bytes;
          }
          if (guardar) Objetos[c][id] = melhor;
        }
      }
      return p == fim;
    }

    // ---------------------------------------------------------------- spr
    void LerCabecalhoSpr() {
      using (var fs = Novo()) {
        tamSpr = fs.Length; if (tamSpr < 12) throw new Exception("O arquivo .spr está vazio ou incompleto.");
        var h = new byte[8]; Ler(fs, h, 0, 8); AssinaturaSpr = BitConverter.ToUInt32(h, 0);
        if (!Tabela(fs, 8, BitConverter.ToUInt32(h, 4)) && !Tabela(fs, 6, BitConverter.ToUInt16(h, 4)))
          throw new Exception("Não reconheci o formato deste .spr. Ele pode estar criptografado ou incompleto.");
        // amostra: descobre se tem canal alfa e o tamanho da sprite
        int ok3 = 0, ok4 = 0, max3 = 0, max4 = 0, tot = 0; int passo = Math.Max(1, offs.Length / 4000);
        for (int i = 0; i < offs.Length; i += passo) {
          var b = Bloco(fs, offs[i]); if (b == null) continue; tot++;
          int t3 = Pixels(b, 3), t4 = Pixels(b, 4);
          if (t3 >= 0) { ok3++; max3 = Math.Max(max3, t3); } if (t4 >= 0) { ok4++; max4 = Math.Max(max4, t4); }
        }
        if (tot > 0 && Math.Max(ok3, ok4) < tot * 0.9) throw new Exception("As sprites deste .spr não estão num formato conhecido. O arquivo pode estar criptografado.");
        Alfa = ok4 >= ok3; int mx = Alfa ? max4 : max3;
        Tile = mx <= 1024 ? 32 : mx <= 4096 ? 64 : 128;
        var o = Otfi.Ler(ArqDat); if (o != null && (o.Tamanho == 32 || o.Tamanho == 64 || o.Tamanho == 128) && o.Tamanho > Tile) Tile = o.Tamanho;
      }
    }
    bool Tabela(FileStream fs, int cab, uint n) {
      if (n < 1 || cab + 4L * n > tamSpr) return false;
      var b = new byte[4L * n]; fs.Seek(cab, SeekOrigin.Begin); Ler(fs, b, 0, b.Length);
      var t = new uint[n]; Buffer.BlockCopy(b, 0, t, 0, b.Length);
      long ini = cab + 4L * n; int ruins = 0; foreach (uint o in t) if (o != 0 && (o < ini || o + 5L > tamSpr)) ruins++;
      if (ruins > n / 100) return false;
      offs = t; return true;
    }
    byte[] Bloco(FileStream fs, uint off) {
      if (off == 0 || off + 5L > tamSpr) return null;
      var c = new byte[5]; fs.Seek(off, SeekOrigin.Begin); Ler(fs, c, 0, 5); int n = c[3] | c[4] << 8;
      if (n == 0 || off + 5L + n > tamSpr) return null;
      var b = new byte[n]; Ler(fs, b, 0, n); return b;
    }
    // total de pixels descritos pelo bloco comprimido, ou -1 se ele nao fecha com este numero de canais
    static int Pixels(byte[] b, int canais) {
      int q = 0, w = 0; while (q + 4 <= b.Length) { int t = b[q] | b[q + 1] << 8, c = b[q + 2] | b[q + 3] << 8; q += 4 + c * canais; w += t + c; }
      return q == b.Length ? w : -1;
    }

    // mede a area com pixels de cada sprite uma vez so; o resultado (poucos MB) fica guardado para abrir rapido depois
    void CarregarCaixas(string cache, Action<int> prog) {
      long marca = tamSpr ^ File.GetLastWriteTimeUtc(ArqSpr).Ticks ^ ((long)Tile << 48);
      try {
        if (File.Exists(cache)) { var b = File.ReadAllBytes(cache); if (b.Length == 8 + 4L * offs.Length && BitConverter.ToInt64(b, 0) == marca) { caixas = new byte[b.Length - 8]; Buffer.BlockCopy(b, 8, caixas, 0, caixas.Length); return; } }
      } catch (IOException) { }
      caixas = new byte[4L * offs.Length];
      var ordem = Enumerable.Range(0, offs.Length).ToArray(); var chave = (uint[])offs.Clone(); Array.Sort(chave, ordem);
      var buf = new byte[8 << 20]; long ini = 0; int tam = 0; int canais = Alfa ? 4 : 3, lim = Tile * Tile, ult = -1;
      using (var fs = Novo()) for (int k = 0; k < ordem.Length; k++) {
        long o = chave[k]; if (o == 0 || o + 5 > tamSpr) continue;
        if (o < ini || o + 70000 > ini + tam && ini + tam < tamSpr) { ini = o; fs.Seek(o, SeekOrigin.Begin); tam = LerAte(fs, buf); }
        int p = (int)(o - ini); if (p + 5 > tam) continue;
        int n = buf[p + 3] | buf[p + 4] << 8, q = p + 5, fim = q + n; if (n == 0 || fim > tam) continue;
        int w = 0, x0 = Tile, y0 = Tile, x1 = 0, y1 = 0; bool bom = true;
        while (q + 4 <= fim) {
          int t = buf[q] | buf[q + 1] << 8, c = buf[q + 2] | buf[q + 3] << 8; q += 4; w += t; if (w + c > lim || q + c * canais > fim) { bom = false; break; }
          if (c > 0) {
            int a = w, z = w + c - 1;
            if (Alfa) { while (a <= z && buf[q + (a - w) * 4 + 3] == 0) a++; while (z >= a && buf[q + (z - w) * 4 + 3] == 0) z--; }   // pixels gravados com alfa 0 nao contam
            if (a <= z) {
              int la = a / Tile, lz = z / Tile; if (la < y0) y0 = la; if (lz + 1 > y1) y1 = lz + 1;
              if (la != lz) { x0 = 0; x1 = Tile; } else { if (a % Tile < x0) x0 = a % Tile; if (z % Tile + 1 > x1) x1 = z % Tile + 1; }
            }
            q += c * canais; w += c;
          }
        }
        if (bom && x1 > 0) { int i = ordem[k] * 4; caixas[i] = (byte)x0; caixas[i + 1] = (byte)y0; caixas[i + 2] = (byte)x1; caixas[i + 3] = (byte)y1; }
        int pc = (int)(100L * k / ordem.Length); if (pc != ult) { ult = pc; prog(pc); }
      }
      try {
        Directory.CreateDirectory(Path.GetDirectoryName(cache));
        using (var fs = File.Create(cache)) { fs.Write(BitConverter.GetBytes(marca), 0, 8); fs.Write(caixas, 0, caixas.Length); }
      } catch (IOException) { } catch (UnauthorizedAccessException) { }
    }

    void MedirObjetos() {
      foreach (var g in Objetos) foreach (var o in g.Values) {
        int x0 = int.MaxValue, y0 = int.MaxValue, x1 = 0, y1 = 0, cel = o.W * o.H;
        for (int k = 0; k < o.Sprites.Length; k++) {
          uint s = o.Sprites[k]; if (s == 0 || s > offs.Length) continue;
          long i = (s - 1L) * 4; if (caixas[i + 2] == 0) continue;
          int r = k % cel, X = (o.W - 1 - r % o.W) * Tile, Y = (o.H - 1 - r / o.W) * Tile;
          x0 = Math.Min(x0, X + caixas[i]); y0 = Math.Min(y0, Y + caixas[i + 1]); x1 = Math.Max(x1, X + caixas[i + 2]); y1 = Math.Max(y1, Y + caixas[i + 3]);
        }
        o.Vazio = x1 == 0; if (!o.Vazio) { o.X0 = x0; o.Y0 = y0; o.X1 = x1; o.Y1 = y1; }
      }
    }

    // ---------------------------------------------------------------- imagem
    // sheet RGBA do objeto: colunas = quadros; linhas = padrao Z, Y, X e camadas
    public byte[] Sheet(Objeto o, out int larg, out int alt) {
      int W = o.W * Tile, H = o.H * Tile; larg = W * o.Quadros; alt = H * o.Linhas;
      if ((long)larg * alt * 4 > int.MaxValue) throw new Exception("Objeto grande demais para montar a imagem.");
      var px = new byte[larg * alt * 4]; int cel = o.W * o.H, canais = Alfa ? 4 : 3;
      FileStream fs; if (!leitores.TryTake(out fs)) fs = Novo();
      try {
        var usos = new Dictionary<uint, List<int>>();
        for (int k = 0; k < o.Sprites.Length; k++) {
          uint s = o.Sprites[k]; if (s == 0 || s > offs.Length || caixas[(s - 1L) * 4 + 2] == 0) continue;
          List<int> l; if (!usos.TryGetValue(s, out l)) usos[s] = l = new List<int>(); l.Add(k);
        }
        foreach (var u in usos.OrderBy(x => offs[x.Key - 1])) {
          var b = Bloco(fs, offs[u.Key - 1]); if (b == null) continue;
          foreach (int k in u.Value) {
            int cx = k / cel, r = k % cel, X = cx / o.Linhas * W + (o.W - 1 - r % o.W) * Tile, Y = cx % o.Linhas * H + (o.H - 1 - r / o.W) * Tile;
            int q = 0, w = 0;
            while (q + 4 <= b.Length) {
              w += b[q] | b[q + 1] << 8; int c = b[q + 2] | b[q + 3] << 8; q += 4;
              for (; c > 0 && w < Tile * Tile; c--, w++, q += canais) {
                byte a = Alfa ? b[q + 3] : (byte)255; if (a == 0) continue;
                int d = ((Y + w / Tile) * larg + X + w % Tile) * 4; px[d] = b[q]; px[d + 1] = b[q + 1]; px[d + 2] = b[q + 2]; px[d + 3] = a;
              }
            }
          }
        }
      } finally { leitores.Add(fs); }
      return px;
    }

    FileStream Novo() { return new FileStream(ArqSpr, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1 << 16); }
    static void Ler(Stream s, byte[] b, int o, int n) { while (n > 0) { int r = s.Read(b, o, n); if (r <= 0) throw new EndOfStreamException("Arquivo .spr incompleto."); o += r; n -= r; } }
    static int LerAte(Stream s, byte[] b) { int o = 0; while (o < b.Length) { int r = s.Read(b, o, b.Length - o); if (r <= 0) break; o += r; } return o; }
    public void Dispose() { FileStream f; while (leitores.TryTake(out f)) f.Dispose(); }
  }

  // Tibia.otfi (opcional): so serve de dica, o formato e sempre conferido
  class Otfi {
    public bool Extended, Duracao, Grupos; public int Tamanho;
    public static Otfi Ler(string dat) {
      string p = Path.ChangeExtension(dat, ".otfi"); if (!File.Exists(p)) return null;
      var o = new Otfi();
      foreach (var l in File.ReadAllLines(p)) {
        int i = l.IndexOf(':'); if (i < 0) continue; string k = l.Substring(0, i).Trim(), v = l.Substring(i + 1).Trim(); bool s = v == "true";
        if (k == "extended") o.Extended = s; else if (k == "frame-durations") o.Duracao = s; else if (k == "frame-groups") o.Grupos = s; else if (k == "sprite-size") int.TryParse(v, out o.Tamanho);
      }
      return o;
    }
  }

  static class Png {
    static readonly uint[] T = Enumerable.Range(0, 256).Select(n => { uint c = (uint)n; for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320 ^ c >> 1 : c >> 1; return c; }).ToArray();
    public static byte[] Codificar(byte[] rgba, int w, int h) {
      var bruto = new byte[(w * 4 + 1) * h]; for (int y = 0; y < h; y++) Buffer.BlockCopy(rgba, y * w * 4, bruto, y * (w * 4 + 1) + 1, w * 4);
      var z = new MemoryStream(); z.WriteByte(0x78); z.WriteByte(0x01);
      using (var d = new DeflateStream(z, CompressionLevel.Fastest, true)) d.Write(bruto, 0, bruto.Length);
      uint a = 1, b = 0; for (int i = 0; i < bruto.Length;) { int n = Math.Min(5552, bruto.Length - i); while (n-- > 0) { a += bruto[i++]; b += a; } a %= 65521; b %= 65521; }
      Be(z, b << 16 | a);
      var o = new MemoryStream(); o.Write(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }, 0, 8);
      var ih = new MemoryStream(); Be(ih, (uint)w); Be(ih, (uint)h); ih.Write(new byte[] { 8, 6, 0, 0, 0 }, 0, 5);
      Parte(o, "IHDR", ih.ToArray()); Parte(o, "IDAT", z.ToArray()); Parte(o, "IEND", new byte[0]); return o.ToArray();
    }
    static void Be(Stream s, uint v) { s.WriteByte((byte)(v >> 24)); s.WriteByte((byte)(v >> 16)); s.WriteByte((byte)(v >> 8)); s.WriteByte((byte)v); }
    static void Parte(Stream s, string tipo, byte[] d) {
      Be(s, (uint)d.Length); var t = Encoding.ASCII.GetBytes(tipo); uint c = 0xFFFFFFFF;
      foreach (byte x in t) c = T[(c ^ x) & 255] ^ c >> 8; foreach (byte x in d) c = T[(c ^ x) & 255] ^ c >> 8;
      s.Write(t, 0, 4); s.Write(d, 0, d.Length); Be(s, ~c);
    }
  }
}
