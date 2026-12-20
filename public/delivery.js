export function shouldUseSavePicker(settings,pickerAvailable){
  return settings?.saveMode!=='download'&&Boolean(pickerAvailable);
}
