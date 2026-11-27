// JomeApp: de Docker-build (backend/Dockerfile) voert zelf de tests, de typecheck en de web-build (PWA) uit
// en bakt het resultaat in de PocketBase-image. Deploy = het vaste script op de host (zie deploy/jomeapp-deploy.sh).
pipeline {
  agent any
  options { timestamps(); disableConcurrentBuilds(); buildDiscarder(logRotator(numToKeepStr: '10')) }

  stages {
    stage('Controle') {
      steps {
        sh '''
          test -f backend/Dockerfile
          test -f deploy/jomeapp-deploy.sh
          bash -n deploy/jomeapp-deploy.sh
        '''
      }
    }

    stage('Deploy') {
      steps {
        script { env.GIT_SHA = sh(script: 'git rev-parse HEAD', returnStdout: true).trim() }
        // Het script haalt exact deze commit uit GitHub, bouwt (incl. tests) en wacht op /api/health.
        sh 'sudo -n /usr/local/bin/jomeapp-deploy "$GIT_SHA"'
      }
    }
  }
}
