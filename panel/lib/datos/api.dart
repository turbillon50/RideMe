import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:web/web.dart' as web;

import '../config/app_config.dart';

/// Error que ya viene en lenguaje humano desde el servidor.
class ErrorDeCasa implements Exception {
  final String mensaje;
  final int codigo;
  final Map<String, dynamic> extra;
  ErrorDeCasa(this.mensaje, this.codigo, [this.extra = const {}]);

  bool get esDeAcceso => codigo == 401;
  bool get esNegado => codigo == 403;
  bool get pideConfirmar => codigo == 409;

  @override
  String toString() => mensaje;
}

/// Habla con /api. Guarda la sesión en el navegador.
class Api {
  Api._();
  static final Api yo = Api._();

  static const String _llaveToken = 'panel_maestro_token';

  String? _token;
  Map<String, dynamic>? quienSoy;
  Map<String, dynamic> permisos = {};

  String get base {
    if (AppConfig.apiBase.isNotEmpty) return AppConfig.apiBase;
    return '';
  }

  String? get token => _token;
  bool get entrado => _token != null && _token!.isNotEmpty;

  void cargaDelNavegador() {
    try {
      _token = web.window.localStorage.getItem(_llaveToken);
      if (_token != null && _token!.isEmpty) _token = null;
    } catch (_) {
      _token = null;
    }
  }

  void _guarda(String? t) {
    _token = t;
    try {
      if (t == null) {
        web.window.localStorage.removeItem(_llaveToken);
      } else {
        web.window.localStorage.setItem(_llaveToken, t);
      }
    } catch (_) {
      // sin localStorage la sesión vive solo en memoria
    }
  }

  Map<String, String> get _cabeceras => {
        'content-type': 'application/json',
        if (_token != null) 'authorization': 'Bearer $_token',
      };

  Uri _uri(String ruta, [Map<String, dynamic>? consulta]) {
    final limpia = ruta.startsWith('/') ? ruta : '/$ruta';
    final q = (consulta ?? {})
      ..removeWhere((k, v) => v == null || (v is String && v.isEmpty));
    final texto = q.isEmpty
        ? ''
        : '?${q.entries.map((e) => '${Uri.encodeQueryComponent(e.key)}=${Uri.encodeQueryComponent('${e.value}')}').join('&')}';
    return Uri.parse('$base/api$limpia$texto');
  }

  Future<dynamic> _manda(String metodo, String ruta,
      {Map<String, dynamic>? cuerpo, Map<String, dynamic>? consulta}) async {
    final uri = _uri(ruta, consulta);
    late http.Response r;
    try {
      final cuerpoTexto = cuerpo == null ? null : jsonEncode(cuerpo);
      r = switch (metodo) {
        'GET' => await http.get(uri, headers: _cabeceras),
        'POST' => await http.post(uri, headers: _cabeceras, body: cuerpoTexto),
        'PATCH' => await http.patch(uri, headers: _cabeceras, body: cuerpoTexto),
        'PUT' => await http.put(uri, headers: _cabeceras, body: cuerpoTexto),
        'DELETE' => await http.delete(uri, headers: _cabeceras, body: cuerpoTexto),
        _ => throw ErrorDeCasa('Método raro.', 500),
      };
    } on Object {
      throw ErrorDeCasa(
          'No se pudo hablar con el servidor. Revisa tu internet y vuelve a intentar.', 0);
    }

    Map<String, dynamic> datos = {};
    if (r.body.isNotEmpty) {
      try {
        final d = jsonDecode(r.body);
        datos = d is Map<String, dynamic> ? d : {'datos': d};
      } catch (_) {
        datos = {'error': 'El servidor contestó algo que no se entiende.'};
      }
    }

    if (r.statusCode >= 400) {
      if (r.statusCode == 401) _guarda(null);
      throw ErrorDeCasa(
        (datos['error'] ?? 'Algo se atoró. Vuelve a intentar.').toString(),
        r.statusCode,
        datos,
      );
    }
    return datos;
  }

  Future<Map<String, dynamic>> get(String ruta, [Map<String, dynamic>? consulta]) async =>
      (await _manda('GET', ruta, consulta: consulta)) as Map<String, dynamic>;

  Future<Map<String, dynamic>> post(String ruta, [Map<String, dynamic>? cuerpo]) async =>
      (await _manda('POST', ruta, cuerpo: cuerpo)) as Map<String, dynamic>;

  Future<Map<String, dynamic>> patch(String ruta, [Map<String, dynamic>? cuerpo]) async =>
      (await _manda('PATCH', ruta, cuerpo: cuerpo)) as Map<String, dynamic>;

  Future<Map<String, dynamic>> put(String ruta, [Map<String, dynamic>? cuerpo]) async =>
      (await _manda('PUT', ruta, cuerpo: cuerpo)) as Map<String, dynamic>;

  Future<Map<String, dynamic>> borra(String ruta) async =>
      (await _manda('DELETE', ruta)) as Map<String, dynamic>;

  // ───────────────────────── acceso ───────────────────────────────────────
  Future<void> entra(String clave, {String? correo}) async {
    final r = await post('/acceso/entrar', {
      'clave': clave,
      if (correo != null && correo.isNotEmpty) 'correo': correo,
    });
    _guarda(r['token'] as String);
    quienSoy = (r['yo'] as Map).cast<String, dynamic>();
    permisos = ((r['permisos'] ?? {}) as Map).cast<String, dynamic>();
  }

  Future<bool> recuperaSesion() async {
    cargaDelNavegador();
    if (!entrado) return false;
    try {
      final r = await get('/acceso/yo');
      quienSoy = (r['yo'] as Map).cast<String, dynamic>();
      permisos = ((r['permisos'] ?? {}) as Map).cast<String, dynamic>();
      return true;
    } on ErrorDeCasa {
      _guarda(null);
      return false;
    }
  }

  Future<void> sale() async {
    try {
      await post('/acceso/salir');
    } on ErrorDeCasa {
      // igual se va
    }
    _guarda(null);
    quienSoy = null;
    permisos = {};
  }

  Future<int> saleDeTodos() async {
    final r = await post('/acceso/salir-todos');
    final n = (r['sesiones_cerradas'] ?? 0) as int;
    _guarda(null);
    quienSoy = null;
    permisos = {};
    return n;
  }

  Future<void> cambiaClave(String actual, String nueva) async {
    await post('/acceso/cambiar-clave', {'actual': actual, 'nueva': nueva});
  }

  // ───────────────────────── permisos ─────────────────────────────────────
  bool puedo(String modulo, String accion) {
    final m = permisos[modulo];
    if (m == null) return false;
    final acciones = (m['acciones'] as List?) ?? const [];
    return acciones.contains(accion);
  }

  bool veo(String modulo) => permisos.containsKey(modulo);

  Map<String, dynamic>? limitesDe(String modulo) {
    final m = permisos[modulo];
    if (m == null) return null;
    return (m['limites'] as Map?)?.cast<String, dynamic>();
  }

  // ───────────────────────── datos genéricos ──────────────────────────────
  Future<List<Map<String, dynamic>>> lista(String tabla,
      {String? buscar, int limite = 200}) async {
    final r = await get('/datos/$tabla', {'q': buscar, 'limite': limite});
    return ((r['filas'] ?? []) as List).map((e) => (e as Map).cast<String, dynamic>()).toList();
  }

  Future<Map<String, dynamic>> agrega(String tabla, Map<String, dynamic> datos) async {
    final r = await post('/datos/$tabla', datos);
    return (r['fila'] as Map).cast<String, dynamic>();
  }

  Future<Map<String, dynamic>> cambia(
      String tabla, String id, Map<String, dynamic> datos) async {
    final r = await patch('/datos/$tabla/$id', datos);
    return (r['fila'] as Map).cast<String, dynamic>();
  }

  Future<void> quita(String tabla, String id) => borra('/datos/$tabla/$id');

  String urlExportar(String tabla) => _uri('/datos/$tabla/exportar').toString();

  // ───────────────────────── subir archivos ───────────────────────────────
  Future<Map<String, dynamic>> sube(
      Uint8List bytes, String nombre, String tipo, {String carpeta = 'general'}) async {
    final uri = _uri('/archivos/subir', {'nombre': nombre, 'carpeta': carpeta});
    final r = await http.post(uri,
        headers: {
          if (_token != null) 'authorization': 'Bearer $_token',
          'content-type': tipo,
          'x-tipo-archivo': tipo,
        },
        body: bytes);
    final datos = r.body.isEmpty
        ? <String, dynamic>{}
        : (jsonDecode(r.body) as Map).cast<String, dynamic>();
    if (r.statusCode >= 400) {
      throw ErrorDeCasa(
          (datos['error'] ?? 'No se pudo subir el archivo.').toString(), r.statusCode, datos);
    }
    return (datos['archivo'] as Map).cast<String, dynamic>();
  }
}
