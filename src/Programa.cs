// Hub Visualizer - feito por Nort0n - https://github.com/Nortonsdev/hub-visualizer
// Janela do programa (WinForms + WebView2). A interface fica na pasta app; as sprites sao lidas do cliente escolhido pelo usuario.
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.IO; using System.Reflection; using System.Threading.Tasks;
using System.Web.Script.Serialization; using System.Windows.Forms;
using Microsoft.Web.WebView2.Core; using Microsoft.Web.WebView2.WinForms;

namespace HubVisualizer {
  static class Programa {
    public const string Nome = "Hub Visualizer - feito por Nort0n";
    public const string Site = "https://github.com/Nortonsdev/hub-visualizer";
    public static readonly string Versao = Assembly.GetExecutingAssembly().GetName().Version.ToString(3);
    static readonly Color Fundo = Color.FromArgb(12, 10, 9);

    [STAThread] static void Main(string[] args) {
      Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
      string app = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app"), raiz = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "HubVisualizer");
      if (!File.Exists(Path.Combine(app, "index.html"))) { MessageBox.Show("A pasta \"app\" não está ao lado do programa.\r\nExtraia o zip inteiro antes de abrir.", Nome); return; }
      var bib = new Biblioteca(raiz);
      if (args.Length > 0 && File.Exists(args[0])) try { bib.Adicionar(args[0]); } catch (Exception e) { MessageBox.Show(e.Message, Nome); }
      else bib.AbrirUltimo();
      Application.Run(new Janela(bib, app, raiz));
    }

    class Janela : Form {
      readonly Biblioteca bib; readonly Exportador exp; readonly WebView2 wv;
      public Janela(Biblioteca bib, string app, string raiz) {
        this.bib = bib; exp = new Exportador(() => bib.Aberto, bib.NomeDe);
        var tela = Screen.PrimaryScreen.WorkingArea; Text = Nome; BackColor = Fundo; StartPosition = FormStartPosition.CenterScreen;
        Size = new Size((int)(tela.Width * .85), (int)(tela.Height * .88)); MinimumSize = new Size(640, 480);
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (ArgumentException) { }
        wv = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Fundo }; Controls.Add(wv);
        Load += async (s, e) => {
          try {
            await wv.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, Path.Combine(raiz, "webview")));
            var c = wv.CoreWebView2;
            c.SetVirtualHostNameToFolderMapping("app.local", app, CoreWebView2HostResourceAccessKind.Allow);
            c.AddWebResourceRequestedFilter("https://dados.local/*", CoreWebView2WebResourceContext.All); c.WebResourceRequested += Pedido;
            c.Settings.AreDefaultContextMenusEnabled = false; c.Settings.IsStatusBarEnabled = false; c.Settings.AreHostObjectsAllowed = false;
            c.NewWindowRequested += (o, ev) => ev.Handled = true;
            c.NavigationStarting += (o, ev) => { if (!ev.Uri.StartsWith("https://app.local/")) ev.Cancel = true; };
            c.WebMessageReceived += (o, ev) => { string m; try { m = ev.TryGetWebMessageAsString(); } catch (ArgumentException) { return; } Mensagem(m); };
            c.Navigate("https://app.local/index.html");
          } catch (Exception ex) { MessageBox.Show("Não consegui abrir a interface: " + ex.Message + "\r\n\r\nInstale o Microsoft Edge WebView2 Runtime.", Nome); Close(); }
        };
      }

      // responde os pedidos da interface (dados e imagens) sem travar a janela
      async void Pedido(object s, CoreWebView2WebResourceRequestedEventArgs e) {
        var espera = e.GetDeferral(); var env = wv.CoreWebView2.Environment; string caminho = new Uri(e.Request.Uri).AbsolutePath;
        try {
          string tipo = null; byte[] b = null;
          await Task.Run(() => { try { b = bib.Responder(caminho, out tipo); } catch (Exception ex) { Debug.WriteLine(ex); } });
          string cab = "Access-Control-Allow-Origin: *\r\nCache-Control: no-store";
          e.Response = b == null ? env.CreateWebResourceResponse(null, 404, "Not Found", cab) : env.CreateWebResourceResponse(new MemoryStream(b), 200, "OK", cab + "\r\nContent-Type: " + tipo);
        } catch (ObjectDisposedException) { } finally { espera.Complete(); }
      }
      void Enviar(string json) { try { BeginInvoke((Action)(() => { if (wv.CoreWebView2 != null) wv.CoreWebView2.PostWebMessageAsString(json); })); } catch (InvalidOperationException) { } }
      void Avisar(string tipo, string msg) { Enviar(new JavaScriptSerializer().Serialize(new Dictionary<string, object> { { "tipo", tipo }, { "msg", msg } })); }

      void Mensagem(string msg) {
        Dictionary<string, object> q; try { q = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(msg); } catch (Exception) { return; }
        Func<string, string> v = k => { object o; return q.TryGetValue(k, out o) && o != null ? Convert.ToString(o) : ""; };
        try {
          switch (v("acao")) {
            case "adicionar":
              using (var d = new OpenFileDialog { Title = "Escolha o Tibia.dat do cliente", Filter = "Tibia.dat ou Tibia.spr|*.dat;*.spr", CheckFileExists = true })
                if (d.ShowDialog(this) == DialogResult.OK) { bib.Adicionar(d.FileName); Avisar("recarregar", ""); }
              break;
            case "exemplo": bib.Adicionar(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "exemplo", "Tibia.dat")); Avisar("recarregar", ""); break;
            case "usar": bib.Usar(v("id")); Avisar("recarregar", ""); break;
            case "renomear": bib.Renomear(v("id"), v("nome")); Avisar("recarregar", ""); break;
            case "remover": bib.Remover(v("id")); Avisar("recarregar", ""); break;
            case "nomear": bib.Nomear(v("cat"), int.Parse(v("id")), v("nome")); break;
            case "importarNomes":
              using (var d = new OpenFileDialog { Title = "Importar nomes", Filter = "Arquivo de nomes (*.txt)|*.txt" })
                if (d.ShowDialog(this) == DialogResult.OK) { bib.ImportarNomes(d.FileName); Avisar("recarregar", ""); }
              break;
            case "exportarNomes":
              using (var d = new SaveFileDialog { Title = "Exportar nomes", FileName = "nomes.txt", Filter = "Arquivo de nomes (*.txt)|*.txt" })
                if (d.ShowDialog(this) == DialogResult.OK) { bib.ExportarNomes(d.FileName); Avisar("ok", "Nomes salvos em " + d.FileName); }
              break;
            case "site": Process.Start(new ProcessStartInfo(Programa.Site) { UseShellExecute = true }); break;
            default: exp.Mensagem(this, msg, Enviar); break;
          }
        } catch (Exception ex) { Avisar("erro", ex.Message); }
      }
    }
  }
}
