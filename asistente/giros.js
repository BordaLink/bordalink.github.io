// La hoja de cada giro. La usan Link (para saber qué anotar) y asistente/orden/ (para mostrarla e imprimirla).
// doc: cómo se llama la hoja. estados: por dónde pasa. campos: [nombre, tipo, opciones]. firma: si el cliente firma. precios: si lleva conceptos y total.
const HOJAS = {
  comida: { doc: 'Comanda', estados: ['Recibida', 'Preparando', 'Lista', 'Entregada', 'Cancelada'], precios: 1, abono: 'Pagado', campos: [['Tipo', 'op', ['Comer aquí', 'Para llevar', 'A domicilio', 'Evento']], ['Mesa'], ['Hora', 'fh'], ['Dirección', 'lg'], ['Forma de pago', 'op', ['Efectivo', 'Tarjeta', 'Transferencia']], ['Sin / extras', 'lg']] },
  mecanico: { doc: 'Orden de servicio', estados: ['Recibido', 'En diagnóstico', 'Esperando autorización', 'En reparación', 'Listo', 'Entregado', 'Cancelado'], precios: 1, firma: 1, abono: 'Anticipo', campos: [['Marca y modelo'], ['Año'], ['Placas'], ['Color'], ['Kilometraje'], ['Gasolina', 'op', ['Reserva', '1/4', '1/2', '3/4', 'Lleno']], ['Fecha de entrega', 'fh'], ['Falla que presenta', 'lg'], ['Golpes u objetos al recibir', 'lg'], ['Diagnóstico', 'lg']] },
  belleza: { doc: 'Cita', estados: ['Apartada', 'Confirmada', 'Atendida', 'No llegó', 'Cancelada'], precios: 1, abono: 'Anticipo', campos: [['Servicio'], ['Día y hora', 'fh'], ['Con quién'], ['Duración'], ['Tono o fórmula', 'lg']] },
  tienda: { doc: 'Nota de encargo', estados: ['Pendiente', 'Surtido', 'Entregado', 'Cancelado'], precios: 1, abono: 'Pagado', campos: [['Marca'], ['Hora de entrega', 'fh'], ['Forma de pago', 'op', ['Efectivo', 'Tarjeta', 'Transferencia', 'Fiado']], ['Dirección', 'lg']] },
  inmuebles: { doc: 'Ficha de interesado', estados: ['Nuevo', 'Con visita', 'Negociando', 'Cerrado', 'Descartado'], campos: [['Busca', 'op', ['Comprar', 'Rentar', 'Vender', 'Poner en renta']], ['Tipo de inmueble', 'op', ['Casa', 'Departamento', 'Terreno', 'Local', 'Otro']], ['Zona'], ['Presupuesto'], ['Forma de pago o crédito', 'op', ['Contado', 'Infonavit', 'Fovissste', 'Bancario', 'Otro']], ['Recámaras'], ['Día de visita', 'fh'], ['Inmueble que le interesa', 'lg']] },
  refacciones: { doc: 'Orden de partes', estados: ['Solicitada', 'Cotizada', 'Pedida', 'Lista', 'Entregada', 'Cancelada'], precios: 1, firma: 1, abono: 'Anticipo', campos: [['Número de parte'], ['Modelo'], ['Número de serie'], ['Condición', 'op', ['Nueva', 'Reparada', 'Overhaul', 'Usada']], ['Certificado', 'op', ['Sí', 'No', 'Pendiente']], ['Fecha de entrega', 'fh'], ['Dirección de envío', 'lg']] },
  consultorio: { doc: 'Cita', estados: ['Apartada', 'Confirmada', 'Atendida', 'No llegó', 'Cancelada'], sinDetalle: 1, campos: [['Día y hora', 'fh'], ['Primera vez o seguimiento', 'op', ['Primera vez', 'Seguimiento']], ['Con quién']] },
  construccion: { doc: 'Orden de trabajo', estados: ['Por visitar', 'Cotizado', 'En proceso', 'Terminado', 'Entregado', 'Cancelado'], precios: 1, firma: 1, abono: 'Anticipo', campos: [['Dirección', 'lg'], ['Medidas'], ['Material'], ['Color'], ['Fecha', 'fh'], ['Garantía']] },
  otro: { doc: 'Orden de trabajo', estados: ['Abierta', 'En proceso', 'Lista', 'Entregada', 'Cancelada'], precios: 1, firma: 1, abono: 'Anticipo', campos: [['Fecha de entrega', 'fh']] },
};
// Lo que el dueño agregó en su cuestionario también sale en su hoja
const hojaDe = neg => {
  const n = neg || {}, h = HOJAS[n.giro] || HOJAS.otro, k = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const ya = new Set([...h.campos.map(c => k(c[0])), 'telefono', 'nombre', 'cliente', 'cantidad', 'precio', 'anticipo', 'detalles', 'servicio', 'para llevar o comer aqui', 'sin algun ingrediente', 'modelo', 'marca']);
  return { ...h, campos: [...h.campos, ...(n.preguntar || []).filter(x => !ya.has(k(x))).map(x => [x])] };
};
