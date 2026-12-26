Pod::Spec.new do |s|
  s.name           = 'DuotoneAbertura'
  s.version        = '1.0.0'
  s.summary        = 'A abertura da app, no Core Animation'
  s.description    = 'O eclipse do arranque: imagens paradas, animadas no servidor de desenho do iOS, que nao para com a app ocupada a arrancar.'
  s.author         = 'Duotone'
  s.homepage       = 'https://github.com/duotone/duotone'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'QuartzCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,swift}'
end
