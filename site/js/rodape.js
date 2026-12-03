// Campo "Pergunta pro Ponto" do rodapé.
document.querySelectorAll('[data-ponto-pergunta]').forEach(function (f) {
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var campo = f.querySelector('input');
    var t = campo.value.trim();
    if (!t || !window.Ponto) return;
    var r = window.Ponto.ask(t);
    var c = window.Ponto.companionInstance;
    if (c) c.say(r && r.found ? r.text : 'Ainda não sei responder isso. Tenta perguntar de outro jeito.', { title: r && r.found ? r.title : 'Ponto' });
    campo.value = '';
  });
});
