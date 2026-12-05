import { crumb, heading, shell } from '../ui/templates.js';

export function participationForm() {
  return shell(crumb('comunidad', 'Comunidad') +
    heading('Formulario de demostración', 'Hay lugar para tu mirada.', 'Prueba el recorrido con datos inventados. Esta maqueta no envía ni almacena información.') +
    `<p class="notice">No se crea una cuenta, inscripción ni solicitud real. No introduzcas datos personales reales.</p>
    <form id="demo-form" novalidate>
      <div class="form-grid">
        <label>Nombre ficticio<input name="nombre" aria-label="Nombre ficticio" required minlength="2" maxlength="80" autocomplete="off" placeholder="Ej.: Andrea Demo" aria-describedby="err-nombre"><span class="error" id="err-nombre"></span></label>
        <label>Correo ficticio<input name="correo" aria-label="Correo ficticio" type="email" required maxlength="150" autocomplete="off" placeholder="andrea@example.com" aria-describedby="err-correo"><span class="error" id="err-correo"></span></label>
      </div>
      <label>Interés<select name="interes" required aria-describedby="err-interes">
        <option value="">Selecciona una opción</option>
        <option>Conocer la comunidad</option>
        <option>Explorar colaboración</option>
        <option>Mentorías</option>
        <option>Actividad demostrativa</option>
      </select><span class="error" id="err-interes"></span></label>
      <label>Mensaje ficticio<textarea name="mensaje" aria-label="Mensaje ficticio" required minlength="10" maxlength="1000" placeholder="Escribe al menos 10 caracteres de prueba." aria-describedby="err-mensaje"></textarea><span class="error" id="err-mensaje"></span></label>
      <label class="check"><input name="demo" aria-label="Entiendo que es una demostración y usaré datos inventados." type="checkbox" required aria-describedby="err-demo">Entiendo que es una demostración y usaré datos inventados.<span class="error" id="err-demo"></span></label>
      <button type="submit">Probar validación ↗</button> <button type="reset">Limpiar</button>
      <div id="form-status" role="status" tabindex="-1" hidden></div>
    </form>`);
}


export function initForm(root){const form=root.querySelector('#demo-form'),status=root.querySelector('#form-status');function clear(){status.hidden=true;form.querySelectorAll('.error').forEach(x=>x.textContent='');form.querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));}form.addEventListener('reset',clear);form.addEventListener('submit',e=>{e.preventDefault();clear();let first;for(const name of ['nombre','correo','interes','mensaje','demo']){const field=form.elements[name];let msg='';if(name==='demo'&&!field.checked)msg='Confirma que comprendes el carácter demostrativo.';else if(name!=='demo'&&!field.value.trim())msg='Completa este campo con datos ficticios.';else if(name==='nombre'&&field.value.trim().length<2)msg='Escribe al menos 2 caracteres.';else if(name==='correo'&&field.validity.typeMismatch)msg='Usa un formato como nombre@example.com.';else if(name==='mensaje'&&field.value.trim().length<10)msg='Escribe al menos 10 caracteres.';if(msg){root.querySelector('#err-'+name).textContent=msg;field.setAttribute('aria-invalid','true');first??=field;}}if(first){first.focus();return;}form.reset();status.className='form-status';status.hidden=false;status.textContent='Prueba completada: los campos cumplen la validación básica. No se envió ni registró información. La organización no ha recibido ninguna solicitud.';status.focus();});}
